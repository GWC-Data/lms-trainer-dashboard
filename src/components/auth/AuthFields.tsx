"use client";

import React, { useState } from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, Loader2, Lock, Mail } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The building blocks of every signed-out card. /login is the source of truth: each class string below is the one that page
 * has always used, and /login, /forgot-password, /reset-password and /set-password all render these, so they cannot drift.
 */

const INPUT_BASE =
  "h-11 w-full rounded-xl border bg-white pl-9 text-sm text-[#3A2A22] placeholder:text-[#C7B6AC] transition-colors focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:opacity-60";

/** Card title (left-aligned) with an optional small inline status icon, plus the subtitle. */
export function AuthCardHeader({
  title,
  subtitle,
  status,
}: {
  title: string;
  subtitle?: React.ReactNode;
  status?: "success" | "error" | "loading";
}) {
  return (
    <>
      <h1 className="flex items-center gap-2 text-2xl font-bold text-[#3A2A22]">
        {status === "success" && <CheckCircle2 className="h-5 w-5 shrink-0 text-[#2FAE6B]" aria-hidden="true" />}
        {status === "error" && <AlertCircle className="h-5 w-5 shrink-0 text-red-500" aria-hidden="true" />}
        {status === "loading" && <Loader2 className="h-5 w-5 shrink-0 animate-spin text-[#DE896A] motion-reduce:animate-none" aria-hidden="true" />}
        <span>{title}</span>
      </h1>
      {subtitle && <p className="mt-1 text-sm text-[#8C7A70]">{subtitle}</p>}
    </>
  );
}

export function AuthAlert({ children, id }: { children: React.ReactNode; id?: string }) {
  return (
    <div id={id} role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-600">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
}

export function AuthNotice({ children }: { children: React.ReactNode }) {
  return <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-700">{children}</div>;
}

/** Plain-text label, an input with its icon inside and (for passwords) the eye toggle on the right. */
export function AuthField({
  id,
  label,
  icon,
  type = "text",
  value,
  onChange,
  onBlur,
  placeholder,
  autoComplete,
  error,
  labelAside,
  disabled,
  maxLength,
  describedBy,
  autoFocus,
  invalid,
  required,
}: {
  id: string;
  label: string;
  icon: "mail" | "lock";
  type?: "text" | "email" | "password";
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  autoComplete?: string;
  error?: string | null;
  labelAside?: React.ReactNode;
  disabled?: boolean;
  maxLength?: number;
  describedBy?: string;
  autoFocus?: boolean;
  invalid?: boolean;
  required?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const Icon = icon === "mail" ? Mail : Lock;
  const isPassword = type === "password";
  const hasError = Boolean(error) || Boolean(invalid);
  return (
    <div>
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-xs font-medium text-[#6B5A52]">
          {label}
        </label>
        {labelAside}
      </div>
      <div className="relative mt-1">
        <Icon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#C7B6AC]" aria-hidden="true" />
        <input
          id={id}
          type={isPassword && visible ? "text" : type}
          autoComplete={autoComplete}
          autoFocus={autoFocus}
          disabled={disabled}
          maxLength={maxLength}
          required={required}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          placeholder={placeholder}
          aria-invalid={hasError || undefined}
          aria-describedby={describedBy}
          className={cn(
            INPUT_BASE,
            isPassword ? "pr-10" : "pr-3",
            hasError ? "border-red-300 focus:ring-red-200" : "border-[#F0DED4] focus:border-[#DE896A] focus:ring-[#DE896A]/20"
          )}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            disabled={disabled}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-[#C7B6AC] hover:text-[#8C7A70] disabled:pointer-events-none disabled:opacity-50"
            aria-label={visible ? "Hide password" : "Show password"}
          >
            {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        )}
      </div>
      {error && (
        <p id={describedBy?.split(" ")[0]} className="mt-1 text-xs text-red-500">
          {error}
        </p>
      )}
    </div>
  );
}

const PRIMARY =
  "h-11 w-full rounded-xl bg-[#DE896A] text-white shadow-sm shadow-[#DE896A]/30 hover:bg-[#D47A5A] active:bg-[#C26D4D] font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50 flex items-center justify-center gap-2 group mt-2";

/** The "Sign In →" button: brand colour, trailing arrow, spinner + label while loading, brand colour at 50% when disabled. */
export function AuthSubmitButton({
  children,
  loading,
  loadingLabel,
  disabled,
  type = "submit",
  onClick,
  href,
  arrow = true,
}: {
  children: React.ReactNode;
  loading?: boolean;
  loadingLabel?: string;
  disabled?: boolean;
  type?: "submit" | "button";
  onClick?: () => void;
  href?: string;
  arrow?: boolean;
}) {
  const content = loading ? (
    <>
      <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> {loadingLabel ?? children}
    </>
  ) : (
    <>
      {children}
      {arrow && <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />}
    </>
  );
  if (href) {
    return (
      <Link href={href} className={PRIMARY}>
        {content}
      </Link>
    );
  }
  return (
    <button type={type} onClick={onClick} disabled={disabled || loading} className={PRIMARY}>
      {content}
    </button>
  );
}

/** Text link in the style of login's "Forgot Password?". */
export const AUTH_LINK_CLASS = "text-xs font-medium text-[#DE896A] hover:underline";

export function AuthLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className={AUTH_LINK_CLASS}>
      {children}
    </Link>
  );
}

/** "← Back to Sign In": the only secondary navigation, left-aligned under the button. */
export function AuthBackLink({ href = "/login", label = "Back to Sign In" }: { href?: string; label?: string }) {
  return (
    <div className="mt-4">
      <Link href={href} className={cn(AUTH_LINK_CLASS, "inline-flex items-center gap-1")}>
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        {label}
      </Link>
    </div>
  );
}
