import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Toaster } from "sonner";
import StoreProvider from "@/store/StoreProvider";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800"],
  variable: "--font-sans",
  display: "swap",
});


export const metadata: Metadata = {
  title: "TeqCertify LMS — Secure Enterprise Learning Platform",
  description:
    "Official LMS for TN Govt-Linked Institutions and Independent Academies. Role-based, verified certification workflows.",
  // The app ships /assets/favicon.png (the TC symbol); there is no /favicon.ico, which used to 404.
  icons: {
    icon: [{ url: "/assets/favicon.png", type: "image/png" }],
    shortcut: "/assets/favicon.png",
    apple: "/assets/favicon.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning className={inter.variable}>
      <body suppressHydrationWarning className="font-sans min-h-screen bg-[#FDF1EE] text-[#141413] antialiased selection:bg-brand-100 selection:text-brand-900">
        <StoreProvider>
          {children}
          <Toaster position="top-right" richColors closeButton />
        </StoreProvider>
      </body>
    </html>
  );
}
