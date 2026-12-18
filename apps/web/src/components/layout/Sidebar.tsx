"use client";

import Link from "next/link";
import {
  BarChart3,
  GitFork,
  LayoutDashboard,
  MapPin,
  PanelLeftClose,
  PanelLeftOpen,
  SlidersHorizontal,
  TrendingUp,
  X,
} from "lucide-react";
import type { ComponentType } from "react";
import { BrandLogo, BrandWordmark } from "@/components/brand/BrandLogo";
import { PulseIconButton } from "@/components/ui/PulseButton";
import {
  NAVIGATION_GROUPS,
  type NavItemConfig,
  type NavItemId,
} from "@/lib/design-tokens";

const NAV_ICONS: Record<NavItemId, ComponentType<{ className?: string }>> = {
  overview: LayoutDashboard,
  "junction-monitoring": MapPin,
  "traffic-analytics": BarChart3,
  "turning-patterns": GitFork,
  forecasting: TrendingUp,
  simulation: SlidersHorizontal,
};

interface SidebarProps {
  activeNavId?: NavItemId;
  variant?: "desktop" | "drawer";
  collapsed?: boolean;
  onToggleCollapse?: () => void;
  onCloseDrawer?: () => void;
}

function NavItemRow({
  item,
  isActive,
  collapsed,
  onNavigate,
}: {
  item: NavItemConfig;
  isActive: boolean;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const Icon = NAV_ICONS[item.id];

  if (item.status === "active" && item.href) {
    return (
      <Link
        href={item.href}
        onClick={onNavigate}
        aria-current={isActive ? "page" : undefined}
        aria-label={collapsed ? item.label : undefined}
        title={collapsed ? item.label : undefined}
        className={`group relative flex items-center rounded-lg border transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
          collapsed ? "justify-center px-2 py-2.5" : "gap-3 px-3 py-2.5"
        } ${
          isActive
            ? "border-[#333333] bg-[#262626] text-white"
            : "border-transparent text-[#CBD5E1] hover:border-[#2E2E2E] hover:bg-[#222222] hover:text-white"
        }`}
      >
        {isActive && !collapsed ? (
          <span
            aria-hidden="true"
            className="absolute left-0 top-2 bottom-2 w-1 rounded-r bg-[#FF6B00]"
          />
        ) : null}
        <Icon
          className={`h-4 w-4 shrink-0 ${
            isActive ? "text-[#FF6B00]" : "text-[#94A3B8] group-hover:text-white"
          }`}
        />
        {!collapsed ? (
          <span className="whitespace-nowrap text-sm font-medium">
            {item.label}
          </span>
        ) : null}
      </Link>
    );
  }

  return (
    <button
      type="button"
      disabled
      aria-disabled="true"
      aria-label={collapsed ? `${item.label} (Upcoming)` : undefined}
      title={`${item.label} — Upcoming module`}
      className={`flex w-full cursor-not-allowed items-center rounded-lg border border-transparent text-[#94A3B8] transition-colors ${
        collapsed
          ? "justify-center px-2 py-2.5"
          : "justify-between gap-2 px-3 py-2.5 text-left"
      }`}
    >
      <span className="flex items-center gap-3">
        <Icon className="h-4 w-4 shrink-0 text-[#64748B]" />
        {!collapsed ? (
          <span className="whitespace-nowrap text-sm font-medium text-[#CBD5E1]/75">
            {item.label}
          </span>
        ) : null}
      </span>
      {!collapsed ? (
        <span className="shrink-0 rounded border border-[#2E2E2E] bg-[#222222] px-1.5 py-0.5 text-[11px] font-medium text-[#94A3B8]">
          Soon
        </span>
      ) : null}
    </button>
  );
}

export function Sidebar({
  activeNavId = "overview",
  variant = "desktop",
  collapsed = false,
  onToggleCollapse,
  onCloseDrawer,
}: SidebarProps) {
  const isDrawer = variant === "drawer";
  const isCollapsed = !isDrawer && collapsed;

  return (
    <aside
      aria-label="Primary navigation"
      className={`flex h-full flex-col border-r border-[#2E2E2E] bg-[#171717] text-white transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none ${
        isCollapsed ? "w-[80px]" : "w-[276px]"
      }`}
    >
      {/* Brand Header */}
      <div
        className={`flex items-center border-b border-[#2E2E2E] ${
          isCollapsed
            ? "flex-col gap-3 px-2 py-4"
            : "justify-between gap-3 px-4 py-4"
        }`}
      >
        <Link
          href="/"
          onClick={onCloseDrawer}
          className="flex min-w-0 items-center gap-3 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00]"
        >
          <BrandLogo className="h-9 w-9 shrink-0" />
          {!isCollapsed ? <BrandWordmark tone="dark" /> : null}
        </Link>

        {!isDrawer && onToggleCollapse ? (
          <PulseIconButton
            tone="dark"
            onClick={onToggleCollapse}
            ariaLabel={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            ariaExpanded={!isCollapsed}
            className="h-8 w-8"
          >
            {isCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
            )}
          </PulseIconButton>
        ) : null}

        {isDrawer && onCloseDrawer ? (
          <PulseIconButton
            tone="dark"
            onClick={onCloseDrawer}
            ariaLabel="Close navigation menu"
            className="h-8 w-8"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </PulseIconButton>
        ) : null}
      </div>

      {/* Navigation Modules */}
      <nav
        aria-label="Platform modules"
        className={`flex-1 overflow-y-auto py-4 ${
          isCollapsed ? "space-y-3 px-2" : "space-y-4 px-3"
        }`}
      >
        {NAVIGATION_GROUPS.map((group, groupIndex) => (
          <div key={group.id} className="space-y-1">
            {!isCollapsed ? (
              <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-[#94A3B8]">
                {group.label}
              </div>
            ) : groupIndex > 0 ? (
              <div
                aria-hidden="true"
                className="mx-2 border-t border-[#2E2E2E] pt-1"
              />
            ) : null}

            <div className="space-y-1">
              {group.items.map((item) => (
                <NavItemRow
                  key={item.id}
                  item={item}
                  isActive={item.id === activeNavId}
                  collapsed={isCollapsed}
                  onNavigate={isDrawer ? onCloseDrawer : undefined}
                />
              ))}
            </div>
          </div>
        ))}
      </nav>

      {/* Honest Simulation Environment Footer */}
      <div className="border-t border-[#2E2E2E] p-3">
        {isCollapsed ? (
          <div
            title="Simulated Dataset — Demo Mode"
            className="flex flex-col items-center rounded-lg border border-[#2E2E2E] bg-[#262626] px-1.5 py-2 text-center"
          >
            <span className="text-xs font-semibold text-[#FF6B00]">Sim</span>
            <span className="text-[11px] text-[#94A3B8]">Demo</span>
          </div>
        ) : (
          <div className="rounded-lg border border-[#2E2E2E] bg-[#222222] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">
                Simulated Environment
              </span>
              <span className="rounded border border-[#FF6B00]/40 bg-[#FF6B00]/15 px-2 py-0.5 text-xs font-medium text-[#FF6B00]">
                Demo
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#94A3B8]">
              Understand Traffic. Anticipate Congestion.
            </p>
            <div className="mt-2 border-t border-[#2E2E2E] pt-2 text-xs text-[#94A3B8]">
              Team TRINETRA-X &middot; YUGMORA 2026
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
