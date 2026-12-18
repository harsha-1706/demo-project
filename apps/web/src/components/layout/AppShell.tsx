"use client";

import { useEffect, useState, type ReactNode } from "react";
import { DashboardHeader } from "@/components/layout/DashboardHeader";
import { Sidebar } from "@/components/layout/Sidebar";
import type { NavItemId } from "@/lib/design-tokens";
import type { SimulationProvenance } from "@/types/traffic";

interface AppShellProps {
  activeNavId?: NavItemId;
  provenance: SimulationProvenance;
  breadcrumbLabel?: string;
  pageTitle?: string;
  pageDescription?: string;
  hidePageHeading?: boolean;
  children: ReactNode;
}

export function AppShell({
  activeNavId = "overview",
  provenance,
  breadcrumbLabel,
  pageTitle,
  pageDescription,
  hidePageHeading = false,
  children,
}: AppShellProps) {
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isDesktopCollapsed, setIsDesktopCollapsed] = useState(false);

  useEffect(() => {
    if (!isDrawerOpen) {
      return;
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setIsDrawerOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isDrawerOpen]);

  return (
    <div className="flex min-h-screen w-full bg-[#F5F6F8] text-[#111827]">
      {/* Collapsible Charcoal Desktop Sidebar (1024px+ covers 1024, 1280, 1440, 1920) */}
      <div className="hidden lg:sticky lg:top-0 lg:block lg:h-screen lg:shrink-0">
        <Sidebar
          activeNavId={activeNavId}
          variant="desktop"
          collapsed={isDesktopCollapsed}
          onToggleCollapse={() => setIsDesktopCollapsed((prev) => !prev)}
        />
      </div>

      {/* Accessible Slide-Over Drawer for Mobile & Tablet Portrait (< 1024px) */}
      {isDrawerOpen ? (
        <div
          id="mobile-navigation-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="TrafficPulse navigation"
          className="fixed inset-0 z-50 flex lg:hidden"
        >
          <button
            type="button"
            aria-label="Close navigation overlay"
            onClick={() => setIsDrawerOpen(false)}
            className="fixed inset-0 bg-[#111827]/50 backdrop-blur-xs"
          />
          <div className="relative z-10 h-full">
            <Sidebar
              activeNavId={activeNavId}
              variant="drawer"
              onCloseDrawer={() => setIsDrawerOpen(false)}
            />
          </div>
        </div>
      ) : null}

      {/* Main Content Workspace */}
      <div className="flex min-w-0 flex-1 flex-col">
        <DashboardHeader
          regionLabel={provenance.regionLabel}
          modeLabel={provenance.modeLabel}
          sampleObservationTimestamp={provenance.sampleObservationTimestamp}
          breadcrumbLabel={breadcrumbLabel}
          title={pageTitle}
          description={pageDescription}
          hidePageHeading={hidePageHeading}
          isDrawerOpen={isDrawerOpen}
          onOpenDrawer={() => setIsDrawerOpen(true)}
        />

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 px-4 py-6 focus:outline-none sm:px-6 lg:px-8"
        >
          <div className="mx-auto w-full max-w-[1600px]">{children}</div>
        </main>
      </div>
    </div>
  );
}
