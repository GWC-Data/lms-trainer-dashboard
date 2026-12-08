"use client";

import { useState } from "react";
import { Check, Eye, EyeOff, X } from "lucide-react";
import { Input } from "@/components/ui/Input";
import { cn } from "@/lib/utils";

/** Backend limit (`Field.password()`): at most 128 characters, so the inputs stop there. */
export const PASSWORD_MAX = 128;

export interface PasswordRule {
  label: string;
  test: (next: string, current: string) => boolean;
  /** Rules that describe the new password itself drive the 4-segment strength bar. */
  strength: boolean;
  /** Optional: true when the typed values actively break the rule (shown in red with `violationLabel`, not as a grey dot). */
  violated?: (next: string, current: string) => boolean;
  violationLabel?: string;
}

/**
 * Mirror of the server's `Field.password()` (backend `src/core/validate.ts`, `Field.password`): 8-128 characters, a lowercase
 * letter, an uppercase letter and a digit. POST /auth/change-password, /auth/reset-password and /auth/accept-invite all use it.
 */
export const PASSWORD_RULES: PasswordRule[] = [
  { label: "At least 8 characters", test: (v) => v.length >= 8 && v.length <= PASSWORD_MAX, strength: true },
  { label: "One uppercase letter", test: (v) => /[A-Z]/.test(v), strength: true },
  { label: "One lowercase letter", test: (v) => /[a-z]/.test(v), strength: true },
  { label: "One numeric digit", test: (v) => /\d/.test(v), strength: true },
];

/** change-password only: the service rejects a new password equal to the current one. */
export const DIFFERENT_FROM_CURRENT_RULE: PasswordRule = {
  label: "Different from current password",
  test: (v, current) => v.length > 0 && current.length > 0 && v !== current,
  strength: false,
  violated: (v, current) => v.length > 0 && current.length > 0 && v === current,
  violationLabel: "Must be different from current password",
};

const STRENGTH_COLOURS = ["bg-[#E5E7EB]", "bg-[#EF4444]", "bg-[#F59E0B]", "bg-[#84CC16]", "bg-[#22C55E]"];

/** Evaluates every rule; `allMet` is what gates the submit button. */
export function evaluatePasswordRules(rules: PasswordRule[], next: string, current = "") {
  const results = rules.map((rule) => rule.test(next, current));
  const metCount = results.filter(Boolean).length;
  const strengthCount = rules.reduce((n, rule, i) => n + (rule.strength && results[i] ? 1 : 0), 0);
  return { results, metCount, strengthCount, allMet: metCount === rules.length };
}

/** First unmet complexity rule as a sentence (the same wording the server would answer with), or null. */
export const validatePassword = (password: string): string | null => {
  if (password.length < 8) return "Password must be at least 8 characters long.";
  if (password.length > PASSWORD_MAX) return `Password must be ${PASSWORD_MAX} characters or fewer.`;
  if (!/[A-Z]/.test(password)) return "Password must include at least one uppercase letter.";
  if (!/[a-z]/.test(password)) return "Password must include at least one lowercase letter.";
  if (!/\d/.test(password)) return "Password must include at least one numeric digit.";
  return null;
};

export function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  placeholder,
  invalid,
  describedBy,
  autoFocus,
  disabled,
}: {
  id: string;
  value: string;
  onChange: (val: string) => void;
  autoComplete: string;
  placeholder: string;
  invalid?: boolean;
  describedBy?: string;
  autoFocus?: boolean;
  disabled?: boolean;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative flex items-center">
      <Input
        id={id}
        type={visible ? "text" : "password"}
        autoComplete={autoComplete}
        required
        autoFocus={autoFocus}
        disabled={disabled}
        maxLength={PASSWORD_MAX}
        placeholder={placeholder}
        invalid={invalid}
        describedBy={describedBy}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-[42px] rounded-[6px] pr-11 text-[14px] placeholder:text-[#9CA3AF] max-sm:min-h-11 max-sm:text-base"
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        disabled={disabled}
        aria-label={visible ? "Hide password" : "Show password"}
        className="absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[6px] text-[#64748B] transition-[background-color,color,transform] duration-150 hover:bg-[#F1F5F9] hover:text-[#102747] active:scale-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#DE896A] disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none max-sm:h-10 max-sm:w-10"
      >
        {visible ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
      </button>
    </div>
  );
}

/** Live "Password requirements" block: met counter, 4-segment strength bar and the tick list. */
export function PasswordRequirements({
  id,
  rules,
  password,
  current = "",
  className,
  compact = false,
}: {
  /** Prefix for the element ids; the list is `${id}-rules` so the input can reference it with aria-describedby. */
  id: string;
  rules: PasswordRule[];
  password: string;
  current?: string;
  className?: string;
  /** Tighter spacing for cards that must fit one screen (the signed-out pages). */
  compact?: boolean;
}) {
  const { results, metCount, strengthCount } = evaluatePasswordRules(rules, password, current);

  return (
    <div className={className}>
      <div className="flex items-baseline justify-between gap-2">
        <p id={`${id}-rules-title`} className="text-[13px] font-semibold leading-4 text-[#475569]">
          Password requirements
        </p>
        <p className="text-[12px] tabular-nums text-[#64748B]" aria-live="polite">
          {metCount} of {rules.length} met
        </p>
      </div>
      <div className={cn("grid grid-cols-4 gap-1", compact ? "mt-1.5" : "mt-2")} aria-hidden="true">
        {[1, 2, 3, 4].map((segment) => (
          <span
            key={segment}
            className={cn(
              "h-1 rounded-full transition-colors duration-150 motion-reduce:transition-none",
              segment <= strengthCount ? STRENGTH_COLOURS[strengthCount] : STRENGTH_COLOURS[0]
            )}
          />
        ))}
      </div>
      <ul
        id={`${id}-rules`}
        aria-labelledby={`${id}-rules-title`}
        className={cn("grid grid-cols-1 gap-x-4 min-[380px]:grid-cols-2", compact ? "mt-2 gap-y-1.5" : "mt-3 gap-y-2.5")}
      >
        {rules.map((rule, i) => {
          const met = results[i];
          const broken = !met && Boolean(rule.violated?.(password, current));
          return (
            <li
              key={rule.label}
              className={cn(
                "flex items-center gap-2 text-[12px] leading-4 transition-colors duration-150 motion-reduce:transition-none",
                met ? "text-[#15803D]" : broken ? "font-medium text-destructive" : "text-[#64748B]"
              )}
            >
              {met ? (
                <Check className="form-pop h-3 w-3 shrink-0 stroke-[3] text-[#22C55E]" aria-hidden="true" />
              ) : broken ? (
                <X className="h-3 w-3 shrink-0 stroke-[3] text-destructive" aria-hidden="true" />
              ) : (
                <span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-[#94A3B8]" />
              )}
              <span className="min-w-0">{broken ? rule.violationLabel ?? rule.label : rule.label}</span>
              <span className="sr-only">{met ? "(met)" : "(not met)"}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** "Passwords match" / "Passwords do not match" line under the confirm field (hidden while it is empty). */
export function PasswordMatchStatus({ id, password, confirm }: { id: string; password: string; confirm: string }) {
  const matches = confirm.length > 0 && confirm === password;
  return (
    <p
      id={id}
      role={confirm.length > 0 && !matches ? "alert" : "status"}
      className={cn(
        "text-[12px] font-medium leading-4",
        matches ? "text-[#15803D]" : "text-destructive",
        confirm.length === 0 && "hidden"
      )}
    >
      {confirm.length === 0 ? "" : matches ? "Passwords match" : "Passwords do not match"}
    </p>
  );
}
