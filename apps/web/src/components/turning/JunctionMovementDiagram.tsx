"use client";

import { motion } from "framer-motion";
import { ArrowLeft, ArrowRight, ArrowUp } from "lucide-react";
import { useState } from "react";
import { AnalyticsEmptyState } from "@/components/dashboard/AnalyticsStates";
import { Badge } from "@/components/ui/Badge";
import { MOTION_TIMING } from "@/lib/design-tokens";
import type { TurningDirection, TurningDirectionSummary } from "@/types/traffic";

interface JunctionMovementDiagramProps {
  directions: TurningDirectionSummary[];
  totalClassifiedMovements: number;
  selectedScopeLabel: string;
  onResetFilters: () => void;
}

function getStrokeWidth(percentageShare: number): number {
  // Maps [0..100]% smoothly into [4..11]px so relative volume is visually clear
  return Number((4 + (Math.min(100, Math.max(0, percentageShare)) / 100) * 7).toFixed(1));
}

export function JunctionMovementDiagram({
  directions,
  totalClassifiedMovements,
  selectedScopeLabel,
  onResetFilters,
}: JunctionMovementDiagramProps) {
  const [selectedDirection, setSelectedDirection] =
    useState<TurningDirection | null>(null);

  const left = directions.find((d) => d.direction === "left");
  const straight = directions.find((d) => d.direction === "straight");
  const right = directions.find((d) => d.direction === "right");

  const activeItem = selectedDirection
    ? directions.find((d) => d.direction === selectedDirection) ?? null
    : null;

  const isDimmed = (dir: TurningDirection) =>
    selectedDirection !== null && selectedDirection !== dir;

  return (
    <section
      aria-labelledby="movement-diagram-heading"
      className="flex h-full flex-col justify-between rounded-xl border border-[#E5E7EB] bg-white p-5 shadow-xs"
    >
      <div>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3
                id="movement-diagram-heading"
                className="text-base font-semibold tracking-tight text-[#111827]"
              >
                Illustrative Junction Movement Diagram
              </h3>
              <Badge tone="neutral">Schematic</Badge>
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              Generic directional movement schematic for {selectedScopeLabel}.
              Line thickness is proportional to movement share.
            </p>
          </div>
        </div>

        {totalClassifiedMovements === 0 ? (
          <div className="mt-4">
            <AnalyticsEmptyState
              title="No classified turning movements"
              description="Zero turning movement observations exist for the selected scope."
              onResetFilters={onResetFilters}
            />
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-center">
            {/* Interactive Responsive SVG Intersection Schematic */}
            <div className="lg:col-span-7">
              <div className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#F8FAFC] p-3">
                <svg
                  viewBox="0 0 420 320"
                  role="img"
                  aria-labelledby="svg-diagram-title svg-diagram-desc"
                  className="h-auto w-full"
                >
                  <title id="svg-diagram-title">
                    {`Illustrative Junction Movement Diagram for ${selectedScopeLabel}`}
                  </title>
                  <desc id="svg-diagram-desc">
                    {`Generic schematic showing ${left?.count ?? 0} left turns (${left?.percentageShare.toFixed(1) ?? "0.0"}%), ${straight?.count ?? 0} straight movements (${straight?.percentageShare.toFixed(1) ?? "0.0"}%), and ${right?.count ?? 0} right turns (${right?.percentageShare.toFixed(1) ?? "0.0"}%).`}
                  </desc>

                  <defs>
                    <marker
                      id="arrow-left"
                      viewBox="0 0 10 10"
                      refX="7"
                      refY="5"
                      markerWidth="5"
                      markerHeight="5"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#0284C7" />
                    </marker>
                    <marker
                      id="arrow-straight"
                      viewBox="0 0 10 10"
                      refX="7"
                      refY="5"
                      markerWidth="5"
                      markerHeight="5"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#FF6B00" />
                    </marker>
                    <marker
                      id="arrow-right"
                      viewBox="0 0 10 10"
                      refX="7"
                      refY="5"
                      markerWidth="5"
                      markerHeight="5"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1.5 L 8.5 5 L 0 8.5 z" fill="#7C3AED" />
                    </marker>
                  </defs>

                  {/* Simplified Roadway Geometry */}
                  <rect
                    x="155"
                    y="16"
                    width="110"
                    height="288"
                    rx="6"
                    fill="#E2E8F0"
                  />
                  <rect
                    x="28"
                    y="105"
                    width="364"
                    height="110"
                    rx="6"
                    fill="#E2E8F0"
                  />
                  {/* Center Junction Box */}
                  <rect
                    x="155"
                    y="105"
                    width="110"
                    height="110"
                    fill="#CBD5E1"
                    fillOpacity="0.45"
                  />
                  {/* Dashed Center Guide Lines */}
                  <line
                    x1="210"
                    y1="24"
                    x2="210"
                    y2="100"
                    stroke="#94A3B8"
                    strokeWidth="1.5"
                    strokeDasharray="5 5"
                  />
                  <line
                    x1="210"
                    y1="220"
                    x2="210"
                    y2="296"
                    stroke="#94A3B8"
                    strokeWidth="1.5"
                    strokeDasharray="5 5"
                  />
                  <line
                    x1="36"
                    y1="160"
                    x2="150"
                    y2="160"
                    stroke="#94A3B8"
                    strokeWidth="1.5"
                    strokeDasharray="5 5"
                  />
                  <line
                    x1="270"
                    y1="160"
                    x2="384"
                    y2="160"
                    stroke="#94A3B8"
                    strokeWidth="1.5"
                    strokeDasharray="5 5"
                  />

                  {/* Left Turn Flow Path */}
                  <motion.path
                    d="M 210 278 L 210 194 Q 210 160 176 160 L 66 160"
                    fill="none"
                    stroke="#0284C7"
                    strokeLinecap="round"
                    strokeWidth={getStrokeWidth(left?.percentageShare ?? 0)}
                    strokeOpacity={isDimmed("left") ? 0.22 : 0.95}
                    markerEnd="url(#arrow-left)"
                    initial={false}
                    animate={{ pathLength: 1 }}
                    transition={{
                      duration: 0.6,
                      ease: MOTION_TIMING.easeOut,
                    }}
                    className="cursor-pointer transition-opacity duration-200"
                    onMouseEnter={() => setSelectedDirection("left")}
                    onMouseLeave={() => setSelectedDirection(null)}
                    onClick={() =>
                      setSelectedDirection((prev) =>
                        prev === "left" ? null : "left"
                      )
                    }
                  />

                  {/* Straight Movement Flow Path */}
                  <motion.path
                    d="M 210 278 L 210 52"
                    fill="none"
                    stroke="#FF6B00"
                    strokeLinecap="round"
                    strokeWidth={getStrokeWidth(straight?.percentageShare ?? 0)}
                    strokeOpacity={isDimmed("straight") ? 0.22 : 0.95}
                    markerEnd="url(#arrow-straight)"
                    initial={false}
                    animate={{ pathLength: 1 }}
                    transition={{
                      duration: 0.6,
                      delay: 0.08,
                      ease: MOTION_TIMING.easeOut,
                    }}
                    className="cursor-pointer transition-opacity duration-200"
                    onMouseEnter={() => setSelectedDirection("straight")}
                    onMouseLeave={() => setSelectedDirection(null)}
                    onClick={() =>
                      setSelectedDirection((prev) =>
                        prev === "straight" ? null : "straight"
                      )
                    }
                  />

                  {/* Right Turn Flow Path */}
                  <motion.path
                    d="M 210 278 L 210 194 Q 210 160 244 160 L 354 160"
                    fill="none"
                    stroke="#7C3AED"
                    strokeLinecap="round"
                    strokeWidth={getStrokeWidth(right?.percentageShare ?? 0)}
                    strokeOpacity={isDimmed("right") ? 0.22 : 0.95}
                    markerEnd="url(#arrow-right)"
                    initial={false}
                    animate={{ pathLength: 1 }}
                    transition={{
                      duration: 0.6,
                      delay: 0.16,
                      ease: MOTION_TIMING.easeOut,
                    }}
                    className="cursor-pointer transition-opacity duration-200"
                    onMouseEnter={() => setSelectedDirection("right")}
                    onMouseLeave={() => setSelectedDirection(null)}
                    onClick={() =>
                      setSelectedDirection((prev) =>
                        prev === "right" ? null : "right"
                      )
                    }
                  />

                  {/* Approach Entry Node */}
                  <circle
                    cx="210"
                    cy="278"
                    r="6"
                    fill="#171717"
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  />

                  {/* In-diagram Volume Badges */}
                  <g transform="translate(30, 115)">
                    <rect
                      width="94"
                      height="32"
                      rx="6"
                      fill="#FFFFFF"
                      stroke="#0284C7"
                      strokeWidth="1.25"
                    />
                    <text
                      x="47"
                      y="14"
                      textAnchor="middle"
                      fill="#0369A1"
                      fontSize="10"
                      fontWeight="600"
                    >
                      Left · {left?.percentageShare.toFixed(1) ?? "0.0"}%
                    </text>
                    <text
                      x="47"
                      y="26"
                      textAnchor="middle"
                      fill="#111827"
                      fontSize="10"
                      fontWeight="700"
                    >
                      {(left?.count ?? 0).toLocaleString("en-US")}
                    </text>
                  </g>

                  <g transform="translate(274, 24)">
                    <rect
                      width="112"
                      height="32"
                      rx="6"
                      fill="#FFFFFF"
                      stroke="#FF6B00"
                      strokeWidth="1.25"
                    />
                    <text
                      x="56"
                      y="14"
                      textAnchor="middle"
                      fill="#C2410C"
                      fontSize="10"
                      fontWeight="600"
                    >
                      Straight · {straight?.percentageShare.toFixed(1) ?? "0.0"}%
                    </text>
                    <text
                      x="56"
                      y="26"
                      textAnchor="middle"
                      fill="#111827"
                      fontSize="10"
                      fontWeight="700"
                    >
                      {(straight?.count ?? 0).toLocaleString("en-US")}
                    </text>
                  </g>

                  <g transform="translate(296, 115)">
                    <rect
                      width="94"
                      height="32"
                      rx="6"
                      fill="#FFFFFF"
                      stroke="#7C3AED"
                      strokeWidth="1.25"
                    />
                    <text
                      x="47"
                      y="14"
                      textAnchor="middle"
                      fill="#6D28D9"
                      fontSize="10"
                      fontWeight="600"
                    >
                      Right · {right?.percentageShare.toFixed(1) ?? "0.0"}%
                    </text>
                    <text
                      x="47"
                      y="26"
                      textAnchor="middle"
                      fill="#111827"
                      fontSize="10"
                      fontWeight="700"
                    >
                      {(right?.count ?? 0).toLocaleString("en-US")}
                    </text>
                  </g>

                  <text
                    x="210"
                    y="302"
                    textAnchor="middle"
                    fill="#475569"
                    fontSize="10"
                    fontWeight="600"
                  >
                    Classified Approach Flow
                  </text>
                </svg>
              </div>
            </div>

            {/* Interactive Directional Inspector Controls */}
            <div className="space-y-2.5 lg:col-span-5">
              <div className="rounded-lg border border-[#E5E7EB] bg-[#F8FAFC] p-3 text-xs">
                <div className="font-semibold text-[#111827]">
                  {activeItem
                    ? `${activeItem.label} Selected`
                    : "Select a Direction to Highlight"}
                </div>
                <p className="mt-1 text-[#64748B]">
                  {activeItem
                    ? `${activeItem.count.toLocaleString("en-US")} classified movements (${activeItem.percentageShare.toFixed(1)}% of classified flow).`
                    : `Total classified movements: ${totalClassifiedMovements.toLocaleString("en-US")}.`}
                </p>
              </div>

              {directions.map((item) => {
                const isSelected = selectedDirection === item.direction;
                const Icon =
                  item.direction === "left"
                    ? ArrowLeft
                    : item.direction === "right"
                      ? ArrowRight
                      : ArrowUp;

                return (
                  <button
                    key={item.direction}
                    type="button"
                    aria-pressed={isSelected}
                    onMouseEnter={() => setSelectedDirection(item.direction)}
                    onMouseLeave={() => setSelectedDirection(null)}
                    onClick={() =>
                      setSelectedDirection((prev) =>
                        prev === item.direction ? null : item.direction
                      )
                    }
                    className={`flex w-full items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                      isSelected
                        ? "border-[#C2410C] bg-[#FFF0E5]"
                        : "border-[#E5E7EB] bg-white hover:bg-[#F8FAFC]"
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className="flex h-7 w-7 items-center justify-center rounded-md text-white"
                        style={{ backgroundColor: item.color }}
                      >
                        <Icon className="h-4 w-4" />
                      </span>
                      <span>
                        <span className="block text-sm font-semibold text-[#111827]">
                          {item.label}
                        </span>
                        <span className="block text-xs text-[#64748B]">
                          {item.percentageShare.toFixed(1)}% share
                        </span>
                      </span>
                    </span>
                    <span className="font-mono text-sm font-bold text-[#111827] tabular-nums">
                      {item.count.toLocaleString("en-US")}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      <p className="mt-4 border-t border-[#E5E7EB] pt-3 text-[11px] leading-relaxed text-[#64748B]">
        Illustrative Junction Movement Diagram: generic schematic for directional
        proportions only; does not represent physical intersection geometry, lane
        counts, signal phases, or live trajectories.
      </p>
    </section>
  );
}
