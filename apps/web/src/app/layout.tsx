import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { MotionProvider } from "@/components/motion/MotionPrimitives";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "TrafficPulse | Intelligent Urban Traffic Analytics",
  description:
    "Understand Traffic. Anticipate Congestion. Intelligent urban traffic analytics platform by Team TRINETRA-X for YUGMORA 2026, inspired by the Bengaluru Mobility Challenge 2024.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#F5F6F8] font-sans text-[#111827] selection:bg-[#FFF0E5] selection:text-[#C2410C]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:border focus:border-[#C2410C] focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-[#111827] focus:shadow-sm focus:outline-none"
        >
          Skip to main content
        </a>
        <MotionProvider>{children}</MotionProvider>
      </body>
    </html>
  );
}
