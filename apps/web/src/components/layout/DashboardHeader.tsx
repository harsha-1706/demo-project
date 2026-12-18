"use client";

import {
  ChevronRight,
  Clock,
  FlaskConical,
  MapPin,
  Menu,
} from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { PulseIconButton } from "@/components/ui/PulseButton";

interface DashboardHeaderProps {
  regionLabel: string;
  modeLabel: string;
  sampleObservationTimestamp: string;
  breadcrumbLabel?: string;
  title?: string;
  description?: string;
  hidePageHeading?: boolean;
  isDrawerOpen: boolean;
  onOpenDrawer: () => void;
}

export function DashboardHeader({
  regionLabel,
  modeLabel,
  sampleObservationTimestamp,
  breadcrumbLabel = "Overview",
  title = "Traffic Overview",
  description = "Monitor simulated vehicle volumes, inspect fleet composition, and track junction-level congestion across the Bengaluru demo network.",
  hidePageHeading = false,
  isDrawerOpen,
  onOpenDrawer,
}: DashboardHeaderProps) {
  return (
    <>
      <header className="sticky top-0 z-30 border-b border-[#E5E7EB] bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <PulseIconButton
              tone="light"
              onClick={onOpenDrawer}
              ariaLabel="Open navigation menu"
              ariaExpanded={isDrawerOpen}
              ariaControls="mobile-navigation-drawer"
              className="lg:hidden"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </PulseIconButton>

            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-1.5 text-xs"
            >
              <Link
                href="/"
                className="font-semibold text-[#64748B] transition-colors hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
              >
                TrafficPulse
              </Link>
              <ChevronRight
                className="h-3.5 w-3.5 text-[#94A3B8]"
                aria-hidden="true"
              />
              <span className="font-semibold text-[#C2410C]">
                {breadcrumbLabel}
              </span>
            </nav>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="brand">
              <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{regionLabel}</span>
            </Badge>

            <Badge tone="forecast">
              <FlaskConical
                className="h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              />
              <span>{modeLabel}</span>
            </Badge>

            {!hidePageHeading ? (
              <span className="hidden items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-[#F5F6F8] px-2.5 py-1 font-mono text-xs font-medium text-[#475569] tabular-nums sm:inline-flex">
                <Clock
                  className="h-3.5 w-3.5 shrink-0 text-[#64748B]"
                  aria-hidden="true"
                />
                <span>{sampleObservationTimestamp}</span>
              </span>
            ) : null}

            <Link
              href="/"
              className="hidden rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-xs font-medium text-[#475569] transition-colors hover:border-[#111827] hover:text-[#111827] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] md:inline-flex"
            >
              Product Home
            </Link>
          </div>
        </div>
      </header>

      {!hidePageHeading ? (
        <div className="border-b border-[#E5E7EB] bg-white">
          <div className="mx-auto max-w-[1600px] px-4 py-4 sm:px-6 lg:px-8">
            <h1 className="text-xl font-extrabold tracking-[-0.025em] text-[#111827] sm:text-2xl">
              {title}
            </h1>
            <p className="mt-1 max-w-3xl text-sm text-[#64748B]">{description}</p>
          </div>
        </div>
      ) : null}
    </>
  );
}
