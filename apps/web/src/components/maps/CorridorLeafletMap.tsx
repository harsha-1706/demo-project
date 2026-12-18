"use client";

import "leaflet/dist/leaflet.css";
import { AlertCircle, MapPin } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { CongestionBadge } from "@/components/ui/CongestionBadge";
import type { CongestionLevel } from "@/types/traffic";

export interface MapJunctionNode {
  id: string;
  code: string;
  name: string;
  corridor?: string;
  latitude: number | null;
  longitude: number | null;
  primaryMetricLabel: string;
  primaryMetricValue: string;
  secondaryMetricLabel?: string;
  secondaryMetricValue?: string;
  congestionLevel: CongestionLevel;
  congestionIndex?: number | null;
  isPredicted?: boolean;
}

interface CorridorLeafletMapProps {
  nodes: readonly MapJunctionNode[];
  selectedJunctionId: string | null;
  onSelectJunction: (junctionId: string) => void;
  heightClass?: string;
  modeLabel?: string;
  ariaLabel?: string;
  emptyTitle?: string;
  emptyDescription?: string;
}

const LEVEL_COLORS: Record<Exclude<CongestionLevel, null>, string> = {
  low: "#16A34A",
  moderate: "#D97706",
  high: "#DC2626",
  severe: "#991B1B",
};

function getNodeColor(node: MapJunctionNode): string {
  if (node.congestionLevel && node.congestionLevel in LEVEL_COLORS) {
    return LEVEL_COLORS[node.congestionLevel];
  }
  return node.isPredicted ? "#7C3AED" : "#64748B";
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

/**
 * Reusable Leaflet + OpenStreetMap corridor map built exclusively from
 * backend-supplied junction latitude/longitude coordinates. Includes keyboard
 * accessible selector pills and an honest coordinate fallback when base tiles
 * are unreachable.
 */
export function CorridorLeafletMap({
  nodes,
  selectedJunctionId,
  onSelectJunction,
  heightClass = "h-[360px]",
  modeLabel = "Simulated Traffic Conditions · OpenStreetMap",
  ariaLabel = "Interactive Bengaluru corridor junction map",
  emptyTitle = "No mapped junctions available",
  emptyDescription = "Active junctions with latitude and longitude coordinates will appear here.",
}: CorridorLeafletMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const layerGroupRef = useRef<import("leaflet").LayerGroup | null>(null);
  const onSelectRef = useRef(onSelectJunction);

  useEffect(() => {
    onSelectRef.current = onSelectJunction;
  }, [onSelectJunction]);

  const [tileUnavailable, setTileUnavailable] = useState(false);
  const [mapReady, setMapReady] = useState(false);

  const mappableNodes = useMemo(
    () =>
      nodes.filter(
        (n): n is MapJunctionNode & { latitude: number; longitude: number } =>
          typeof n.latitude === "number" &&
          Number.isFinite(n.latitude) &&
          typeof n.longitude === "number" &&
          Number.isFinite(n.longitude)
      ),
    [nodes]
  );

  // Initialize Leaflet instance once on mount
  useEffect(() => {
    const el = containerRef.current;
    if (!el || mappableNodes.length === 0) {
      return;
    }

    let cancelled = false;

    void import("leaflet").then((L) => {
      if (cancelled || !containerRef.current || mapRef.current) {
        return;
      }

      const map = L.map(containerRef.current, {
        zoomControl: true,
        scrollWheelZoom: false,
        attributionControl: true,
      });

      const tileLayer = L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
          attribution: "&copy; OpenStreetMap contributors",
          maxZoom: 18,
          crossOrigin: true,
        }
      );

      let tileErrors = 0;
      tileLayer.on("tileerror", () => {
        tileErrors += 1;
        if (tileErrors >= 3) {
          setTileUnavailable(true);
        }
      });
      tileLayer.on("tileload", () => {
        setTileUnavailable(false);
      });

      tileLayer.addTo(map);
      const group = L.layerGroup().addTo(map);
      mapRef.current = map;
      layerGroupRef.current = group;

      const bounds = L.latLngBounds(
        mappableNodes.map((n) => [n.latitude, n.longitude] as [number, number])
      );
      if (bounds.isValid()) {
        map.fitBounds(bounds.pad(0.22), { maxZoom: 13 });
      }
      setMapReady(true);
    });

    return () => {
      cancelled = true;
      setMapReady(false);
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
        layerGroupRef.current = null;
      }
    };
    // Initialize once when mappable node availability flips from empty to populated
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mappableNodes.length > 0]);

  // Synchronize markers and active focus cleanly on data/selection changes
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!mapReady || !map || !group || mappableNodes.length === 0) {
      return;
    }

    let cancelled = false;
    void import("leaflet").then((L) => {
      if (cancelled || !layerGroupRef.current || !mapRef.current) {
        return;
      }
      layerGroupRef.current.clearLayers();

      for (const node of mappableNodes) {
        const isSelected = node.id === selectedJunctionId;
        const fill = getNodeColor(node);

        if (isSelected) {
          L.circleMarker([node.latitude, node.longitude], {
            radius: 17,
            color: "#FF6B00",
            weight: 2.5,
            opacity: 0.9,
            fillColor: "#FF6B00",
            fillOpacity: 0.16,
            interactive: false,
          }).addTo(layerGroupRef.current);
        }

        const marker = L.circleMarker([node.latitude, node.longitude], {
          radius: isSelected ? 10 : 8,
          color: isSelected ? "#171717" : "#FFFFFF",
          weight: isSelected ? 2.5 : 2,
          opacity: 1,
          fillColor: fill,
          fillOpacity: 0.92,
        });

        const levelLabel = node.congestionLevel
          ? node.congestionLevel[0].toUpperCase() + node.congestionLevel.slice(1)
          : "Unclassified";

        const tooltipHtml = `
          <div style="min-width:170px;font-family:var(--font-geist-sans),sans-serif;color:#111827;">
            <div style="font-size:11px;font-weight:700;color:#111827;">${escapeHtml(node.name)}</div>
            <div style="font-size:10px;color:#64748B;margin-top:1px;">${escapeHtml(node.code)} · ${escapeHtml(levelLabel)}</div>
            <div style="margin-top:6px;padding-top:5px;border-top:1px solid #E5E7EB;display:flex;justify-content:space-between;gap:10px;font-size:11px;">
              <span style="color:#64748B;">${escapeHtml(node.primaryMetricLabel)}</span>
              <strong style="font-family:var(--font-geist-mono),monospace;">${escapeHtml(node.primaryMetricValue)}</strong>
            </div>
            ${
              node.secondaryMetricLabel && node.secondaryMetricValue
                ? `<div style="margin-top:2px;display:flex;justify-content:space-between;gap:10px;font-size:11px;">
                    <span style="color:#64748B;">${escapeHtml(node.secondaryMetricLabel)}</span>
                    <strong style="font-family:var(--font-geist-mono),monospace;">${escapeHtml(node.secondaryMetricValue)}</strong>
                  </div>`
                : ""
            }
          </div>
        `;

        marker.bindTooltip(tooltipHtml, {
          direction: "top",
          offset: [0, -8],
          opacity: 1,
          className: "tp-leaflet-tooltip",
        });

        marker.on("click", () => {
          onSelectRef.current(node.id);
        });

        marker.addTo(layerGroupRef.current);
      }

      if (selectedJunctionId) {
        const focused = mappableNodes.find((n) => n.id === selectedJunctionId);
        if (focused) {
          mapRef.current.panTo([focused.latitude, focused.longitude], {
            animate: true,
            duration: 0.35,
          });
        }
      } else {
        const bounds = L.latLngBounds(
          mappableNodes.map((n) => [n.latitude, n.longitude] as [number, number])
        );
        if (bounds.isValid()) {
          mapRef.current.fitBounds(bounds.pad(0.22), { maxZoom: 13 });
        }
      }
    });

    return () => {
      cancelled = true;
    };
  }, [mapReady, mappableNodes, selectedJunctionId]);

  if (mappableNodes.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#CBD5E1] bg-[#F8FAFC] px-6 py-12 text-center">
        <MapPin className="h-6 w-6 text-[#64748B]" aria-hidden="true" />
        <p className="mt-2 text-sm font-semibold text-[#111827]">
          {emptyTitle}
        </p>
        <p className="mt-1 max-w-md text-xs text-[#64748B]">
          {emptyDescription}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div
        className={`relative z-0 overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#F1F5F9] ${heightClass}`}
      >
        <div
          ref={containerRef}
          role="region"
          aria-label={ariaLabel}
          className="h-full w-full"
        />

        {tileUnavailable ? (
          <div className="pointer-events-none absolute inset-x-3 top-3 z-[400] flex items-center gap-2 rounded-lg border border-[#FDE68A] bg-white/95 px-3 py-1.5 text-[11px] font-medium text-[#B45309] shadow-xs">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              Base map tiles unreachable; junction markers plotted strictly by
              stored GPS coordinates.
            </span>
          </div>
        ) : null}

        <div className="pointer-events-none absolute bottom-2.5 left-2.5 z-[400] flex flex-wrap items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white/95 px-2.5 py-1 text-[10px] font-medium text-[#475569] shadow-xs">
          <span>{modeLabel}</span>
          <span aria-hidden="true">&middot;</span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
            Low
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#D97706]" />
            Mod
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#DC2626]" />
            High
          </span>
        </div>
      </div>

      {/* Keyboard-Accessible Coordinate Node Selector */}
      <div
        aria-label="Keyboard accessible junction map selector"
        className="flex flex-wrap items-center gap-1.5"
      >
        {mappableNodes.map((node) => {
          const isSelected = node.id === selectedJunctionId;
          return (
            <button
              key={node.id}
              type="button"
              onClick={() => onSelectJunction(node.id)}
              aria-pressed={isSelected}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF6B00] ${
                isSelected
                  ? "border-[#FF6B00] bg-[#FFF0E5] font-semibold text-[#C2410C]"
                  : "border-[#E5E7EB] bg-white text-[#475569] hover:border-[#CBD5E1] hover:text-[#111827]"
              }`}
            >
              <span
                aria-hidden="true"
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: getNodeColor(node) }}
              />
              <span>{node.code}</span>
              <span className="hidden sm:inline-flex">
                <CongestionBadge level={node.congestionLevel} />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
