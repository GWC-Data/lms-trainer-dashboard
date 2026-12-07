"use client";

import React from "react";
import Image from "next/image";
import { BookOpen, TrendingUp, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import "./login-animations.css";

const FEATURES = [
  {
    icon: BookOpen,
    tone: "bg-[#FBECE7] text-[#DE896A]",
    title: "Manage Courses",
    subtitle: "Create & update content",
  },
  {
    icon: Users,
    tone: "bg-[#EEEAFB] text-[#7C6FE0]",
    title: "Track Progress",
    subtitle: "Monitor learner growth",
  },
  {
    icon: TrendingUp,
    tone: "bg-[#E6F7EE] text-[#2FAE6B]",
    title: "Make an Impact",
    subtitle: "Build skilled professionals",
  },
] as const;

/**
 * The split layout shared by every signed-out page (/login, /forgot-password, /reset-password, /set-password): the
 * TEACH · GUIDE · EMPOWER hero on the left (desktop only) and, on the right, the logo, a white card holding the page's own
 * content (`children`) and the footer. Below `lg` the hero is hidden and the logo + card are centred.
 */
export function AuthSplitLayout({ children, label }: { children: React.ReactNode; label?: string }) {
  return (
    <div className="grid min-h-screen grid-cols-1 bg-[#FDF9F7] lg:grid-cols-[1.15fr_1fr] lg:h-screen lg:overflow-hidden">
      {/* Left: branding hero panel (desktop only) */}
      <div className="relative hidden overflow-hidden lg:flex lg:flex-col lg:justify-between lg:px-16 lg:pt-12">
        <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full bg-[#F5D1C4] opacity-50 blur-3xl" />
        <div className="login-anim-float-sm pointer-events-none absolute right-10 top-24 h-40 w-40 rounded-full bg-[#EEEAFB] opacity-60 blur-3xl" />
        <div className="pointer-events-none absolute bottom-0 left-1/3 h-64 w-64 rounded-full bg-[#E6F7EE] opacity-50 blur-3xl" />

        <div className="relative z-10 max-w-xl shrink-0">
          <p
            className="login-anim-fade-up text-xs font-bold uppercase tracking-[0.25em] text-[#DE896A]"
            style={{ animationDelay: "60ms" }}
          >
            Teach <span className="mx-1.5 text-[#EEAF9C]">&bull;</span> Guide{" "}
            <span className="mx-1.5 text-[#EEAF9C]">&bull;</span> Empower
          </p>

          <p
            role="presentation"
            className="mt-4 text-4xl font-extrabold leading-tight text-[#1F2A44] xl:text-[2.75rem]"
          >
            <span className="login-anim-fade-up block" style={{ animationDelay: "160ms" }}>
              Shape Future Skills,
            </span>
            <span
              className="login-anim-fade-up block text-[#DE896A]"
              style={{ animationDelay: "260ms" }}
            >
              One Course at a Time.
            </span>
          </p>

          <p
            className="login-anim-fade-up mt-4 max-w-md text-[15px] text-[#8C7A70]"
            style={{ animationDelay: "360ms" }}
          >
            Log in to manage your courses, track learner progress and make a greater impact.
          </p>

          <div className="mt-8 space-y-3">
            {FEATURES.map((f, i) => (
              <div
                key={f.title}
                className="login-anim-pop flex max-w-[270px] items-center gap-3 rounded-2xl bg-white/80 p-3 shadow-sm shadow-black/[0.03] backdrop-blur-sm"
                style={{ animationDelay: `${460 + i * 130}ms` }}
              >
                <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-xl", f.tone)}>
                  <f.icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#233047]">{f.title}</p>
                  <p className="text-xs text-[#8C7A70]">{f.subtitle}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="pointer-events-none absolute bottom-0 right-0 z-0 flex h-[90%] w-[80%] items-end justify-end lg:pr-8">
          <Image
            src="/assets/trainer.png"
            alt="Trainer illustration"
            width={700}
            height={800}
            priority
            className="max-h-full w-auto max-w-[100%] object-contain object-bottom xl:max-w-[95%] 2xl:max-w-[90%]"
          />
        </div>
      </div>

      {/* Right: one centred block (logo, then the page's card, both top-aligned) with the footer under it */}
      <div className="flex h-full min-h-0 flex-col items-center overflow-y-auto px-4 py-8">
        <div className="my-auto flex w-full flex-col items-center">
          <div className="flex w-full max-w-md flex-col lg:min-h-[548px]">
            <div className="login-anim-fade-up mb-6 flex shrink-0 items-center justify-center lg:justify-end">
              <Image src="/assets/logo.png" alt="TeqCertify" width={160} height={36} priority className="h-8 w-auto object-contain" />
            </div>

            <section
              aria-label={label}
              className="login-anim-fade-up w-full shrink-0 rounded-2xl border border-[#F0EAE6] bg-white p-8 shadow-lg shadow-[#DE896A]/5"
              style={{ animationDelay: "120ms" }}
            >
              {children}
            </section>
          </div>

          <p className="login-anim-fade mt-8 text-center text-xs text-[#C7B6AC]" style={{ animationDelay: "300ms" }}>
            &copy; {new Date().getFullYear()} TeqCertify. All rights reserved.
          </p>
        </div>
      </div>
    </div>
  );
}
