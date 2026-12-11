import type { Metadata } from "next";
import { JetBrains_Mono } from "next/font/google";
import type { ReactNode } from "react";
import { loadResume, text } from "@/lib/resume";
import "./globals.css";

const jetbrains = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
});

const resume = loadResume();
const role = resume.experience[0];

const siteUrl =
  process.env.SITE_URL ??
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: `${resume.name} · ${role.title} @ ${role.org}`,
  description: text(resume.summary),
  icons: { icon: "/shiv.jpeg" },
  openGraph: { type: "profile", title: resume.name },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={jetbrains.variable}>
      <body className="font-mono antialiased">{children}</body>
    </html>
  );
}
