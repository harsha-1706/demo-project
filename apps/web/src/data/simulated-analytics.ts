import type {
  DashboardAnalyticsDataset,
  JunctionMetadata,
  ObservationIntervalRecord,
  ObservationWindowId,
  SimulationProvenance,
  TurningMovementCounts,
  UpcomingModuleCard,
  VehicleCategoryCode,
  VehicleCategoryDefinition,
} from "@/types/traffic";

export const VEHICLE_CATEGORIES: readonly VehicleCategoryDefinition[] = [
  {
    code: "car",
    name: "Cars",
    shortName: "Cars",
    pcuFactor: 1.0,
    displayOrder: 1,
    color: "#FF6B00",
  },
  {
    code: "two_wheeler",
    name: "Two-wheelers",
    shortName: "Two-wheelers",
    pcuFactor: 0.5,
    displayOrder: 2,
    color: "#171717",
  },
  {
    code: "three_wheeler",
    name: "Three-wheelers",
    shortName: "Three-wheelers",
    pcuFactor: 0.8,
    displayOrder: 3,
    color: "#0284C7",
  },
  {
    code: "bus",
    name: "Buses",
    shortName: "Buses",
    pcuFactor: 3.0,
    displayOrder: 4,
    color: "#7C3AED",
  },
  {
    code: "lcv",
    name: "Light Commercial Vehicles (LCVs)",
    shortName: "LCVs",
    pcuFactor: 1.5,
    displayOrder: 5,
    color: "#D97706",
  },
  {
    code: "truck",
    name: "Trucks",
    shortName: "Trucks",
    pcuFactor: 3.0,
    displayOrder: 6,
    color: "#64748B",
  },
  {
    code: "bicycle",
    name: "Bicycles",
    shortName: "Bicycles",
    pcuFactor: 0.25,
    displayOrder: 7,
    color: "#16A34A",
  },
] as const;

export const OBSERVATION_WINDOWS: readonly {
  id: ObservationWindowId;
  label: string;
  description: string;
  startUtc: string;
  endUtc: string;
}[] = [
  {
    id: "full",
    label: "Full Sample (07:00–11:00 IST)",
    description: "4-hour simulated morning observation window",
    startUtc: "2026-12-17T01:30:00.000Z",
    endUtc: "2026-12-17T05:30:00.000Z",
  },
  {
    id: "early_ramp",
    label: "Early Ramp (07:00–09:00 IST)",
    description: "First 2 hours of morning demand buildup",
    startUtc: "2026-12-17T01:30:00.000Z",
    endUtc: "2026-12-17T03:30:00.000Z",
  },
  {
    id: "morning_peak",
    label: "Morning Peak (08:30–10:30 IST)",
    description: "2-hour peak commuter congestion window",
    startUtc: "2026-12-17T03:00:00.000Z",
    endUtc: "2026-12-17T05:00:00.000Z",
  },
] as const;

export const SIMULATION_PROVENANCE: SimulationProvenance = {
  isSimulated: true,
  dataSource: "simulated",
  modeLabel: "Simulated Dataset",
  regionLabel: "Bengaluru Demo Network",
  sampleObservationTimestamp: "17 Dec 2026, 07:00–11:00 IST",
  observationIntervalLabel: "15-min stored intervals",
  sourceNote:
    "Synthetic traffic observations aligned with the TrafficPulse backend schema (inspired by Bengaluru Mobility Challenge 2024). Not real CCTV or government sensor measurements.",
};

/**
 * Representative subset of synthetic demo junctions aligned with
 * `backend/src/simulation/demo-network.js`.
 */
export const DEMO_JUNCTIONS: readonly JunctionMetadata[] = [
  {
    id: "tp-nth-01",
    code: "TP-NTH-01",
    name: "Hebbal North Demo Flyover",
    corridor: "North Airport Express (Demo)",
    city: "TrafficPulse Demo (Bengaluru-Inspired)",
    junctionType: "flyover_interchange",
    laneCount: 8,
    hourlyCapacityPcu: 4200,
    isActive: true,
  },
  {
    id: "tp-orr-01",
    code: "TP-ORR-01",
    name: "Silk Board Demo Interchange",
    corridor: "South Ring Arterial (Demo)",
    city: "TrafficPulse Demo (Bengaluru-Inspired)",
    junctionType: "flyover_interchange",
    laneCount: 8,
    hourlyCapacityPcu: 4500,
    isActive: true,
  },
  {
    id: "tp-orr-02",
    code: "TP-ORR-02",
    name: "Marathahalli Demo Cross",
    corridor: "East Tech Corridor (Demo)",
    city: "TrafficPulse Demo (Bengaluru-Inspired)",
    junctionType: "signalized_4way",
    laneCount: 6,
    hourlyCapacityPcu: 3400,
    isActive: true,
  },
  {
    id: "tp-nth-02",
    code: "TP-NTH-02",
    name: "Mekhri Demo Circle",
    corridor: "North Airport Express (Demo)",
    city: "TrafficPulse Demo (Bengaluru-Inspired)",
    junctionType: "roundabout",
    laneCount: 4,
    hourlyCapacityPcu: 2600,
    isActive: true,
  },
  {
    id: "tp-cbd-01",
    code: "TP-CBD-01",
    name: "Majestic Transit Demo Hub",
    corridor: "Central Transit Loop (Demo)",
    city: "TrafficPulse Demo (Bengaluru-Inspired)",
    junctionType: "signalized_4way",
    laneCount: 6,
    hourlyCapacityPcu: 3000,
    isActive: true,
  },
  {
    id: "tp-sth-01",
    code: "TP-STH-01",
    name: "Jayanagar 4th Block Demo",
    corridor: "South Residential Grid (Demo)",
    city: "TrafficPulse Demo (Bengaluru-Inspired)",
    junctionType: "signalized_4way",
    laneCount: 4,
    hourlyCapacityPcu: 2000,
    isActive: true,
  },
];

// Mirrors `TURNING_SHARES_BY_TYPE` in `backend/src/simulation/traffic-patterns.js`
const TURNING_SHARES_BY_TYPE: Record<
  string,
  { straight: number; left: number; right: number }
> = {
  flyover_interchange: { straight: 0.6, left: 0.22, right: 0.18 },
  signalized_4way: { straight: 0.52, left: 0.25, right: 0.23 },
  signalized_3way: { straight: 0.46, left: 0.28, right: 0.26 },
  roundabout: { straight: 0.44, left: 0.3, right: 0.26 },
  other: { straight: 0.5, left: 0.25, right: 0.25 },
};

function allocateTurningCounts(
  totalVehicles: number,
  junctionType: string,
  slotIndex: number
): TurningMovementCounts {
  const shares =
    TURNING_SHARES_BY_TYPE[junctionType] ?? TURNING_SHARES_BY_TYPE.other;
  // Deterministic slight interval variation (+/- 1.5%) keeping straight >= 0.4
  const shift = ((slotIndex % 5) - 2) * 0.007;
  const leftWeight = Math.max(0.1, shares.left + shift);
  const rightWeight = Math.max(0.1, shares.right - shift * 0.5);

  const left = Math.round(totalVehicles * leftWeight);
  const right = Math.round(totalVehicles * rightWeight);
  const straight = Math.max(0, totalVehicles - left - right);

  return { left, straight, right };
}

// 16 deterministic 15-minute intervals from 07:00 to 11:00 IST (UTC 01:30–05:30)
const INTERVAL_SLOTS_UTC: readonly {
  start: string;
  end: string;
  curve: number;
}[] = [
  { start: "2026-12-17T01:30:00.000Z", end: "2026-12-17T01:45:00.000Z", curve: 0.56 },
  { start: "2026-12-17T01:45:00.000Z", end: "2026-12-17T02:00:00.000Z", curve: 0.62 },
  { start: "2026-12-17T02:00:00.000Z", end: "2026-12-17T02:15:00.000Z", curve: 0.71 },
  { start: "2026-12-17T02:15:00.000Z", end: "2026-12-17T02:30:00.000Z", curve: 0.79 },
  { start: "2026-12-17T02:30:00.000Z", end: "2026-12-17T02:45:00.000Z", curve: 0.88 },
  { start: "2026-12-17T02:45:00.000Z", end: "2026-12-17T03:00:00.000Z", curve: 0.96 },
  { start: "2026-12-17T03:00:00.000Z", end: "2026-12-17T03:15:00.000Z", curve: 1.04 },
  { start: "2026-12-17T03:15:00.000Z", end: "2026-12-17T03:30:00.000Z", curve: 1.11 },
  { start: "2026-12-17T03:30:00.000Z", end: "2026-12-17T03:45:00.000Z", curve: 1.15 },
  { start: "2026-12-17T03:45:00.000Z", end: "2026-12-17T04:00:00.000Z", curve: 1.12 },
  { start: "2026-12-17T04:00:00.000Z", end: "2026-12-17T04:15:00.000Z", curve: 1.06 },
  { start: "2026-12-17T04:15:00.000Z", end: "2026-12-17T04:30:00.000Z", curve: 0.98 },
  { start: "2026-12-17T04:30:00.000Z", end: "2026-12-17T04:45:00.000Z", curve: 0.91 },
  { start: "2026-12-17T04:45:00.000Z", end: "2026-12-17T05:00:00.000Z", curve: 0.85 },
  { start: "2026-12-17T05:00:00.000Z", end: "2026-12-17T05:15:00.000Z", curve: 0.78 },
  { start: "2026-12-17T05:15:00.000Z", end: "2026-12-17T05:30:00.000Z", curve: 0.74 },
];

interface JunctionDemandSeed {
  junctionId: string;
  baseTotals: Record<VehicleCategoryCode, number>;
  baseCongestionIndex: number;
  baseSpeedKmh: number;
  illustrativeNext30Min: number;
}

const JUNCTION_DEMAND_SEEDS: readonly JunctionDemandSeed[] = [
  {
    junctionId: "tp-orr-01",
    baseTotals: {
      car: 225,
      two_wheeler: 260,
      three_wheeler: 68,
      bus: 22,
      lcv: 34,
      truck: 18,
      bicycle: 8,
    },
    baseCongestionIndex: 0.92,
    baseSpeedKmh: 18.4,
    illustrativeNext30Min: 1180,
  },
  {
    junctionId: "tp-nth-01",
    baseTotals: {
      car: 205,
      two_wheeler: 220,
      three_wheeler: 52,
      bus: 20,
      lcv: 30,
      truck: 16,
      bicycle: 7,
    },
    baseCongestionIndex: 0.86,
    baseSpeedKmh: 21.6,
    illustrativeNext30Min: 1020,
  },
  {
    junctionId: "tp-orr-02",
    baseTotals: {
      car: 175,
      two_wheeler: 195,
      three_wheeler: 48,
      bus: 14,
      lcv: 24,
      truck: 10,
      bicycle: 9,
    },
    baseCongestionIndex: 0.74,
    baseSpeedKmh: 24.5,
    illustrativeNext30Min: 890,
  },
  {
    junctionId: "tp-cbd-01",
    baseTotals: {
      car: 128,
      two_wheeler: 172,
      three_wheeler: 64,
      bus: 28,
      lcv: 20,
      truck: 8,
      bicycle: 10,
    },
    baseCongestionIndex: 0.68,
    baseSpeedKmh: 22.8,
    illustrativeNext30Min: 790,
  },
  {
    junctionId: "tp-nth-02",
    baseTotals: {
      car: 118,
      two_wheeler: 142,
      three_wheeler: 36,
      bus: 12,
      lcv: 16,
      truck: 6,
      bicycle: 10,
    },
    baseCongestionIndex: 0.48,
    baseSpeedKmh: 31.2,
    illustrativeNext30Min: 615,
  },
  {
    junctionId: "tp-sth-01",
    baseTotals: {
      car: 92,
      two_wheeler: 124,
      three_wheeler: 32,
      bus: 10,
      lcv: 12,
      truck: 4,
      bicycle: 12,
    },
    baseCongestionIndex: 0.42,
    baseSpeedKmh: 34.0,
    illustrativeNext30Min: 525,
  },
];

function buildDeterministicObservations(): ObservationIntervalRecord[] {
  const junctionById = new Map(DEMO_JUNCTIONS.map((j) => [j.id, j]));
  const records: ObservationIntervalRecord[] = [];

  for (const seed of JUNCTION_DEMAND_SEEDS) {
    const junctionType =
      junctionById.get(seed.junctionId)?.junctionType ?? "signalized_4way";

    INTERVAL_SLOTS_UTC.forEach((slot, idx) => {
      const scaled = (base: number) =>
        Math.max(1, Math.round(base * slot.curve));

      const vehicleCategoryTotals: Record<VehicleCategoryCode, number> = {
        car: scaled(seed.baseTotals.car),
        two_wheeler: scaled(seed.baseTotals.two_wheeler),
        three_wheeler: scaled(seed.baseTotals.three_wheeler),
        bus: scaled(seed.baseTotals.bus),
        lcv: scaled(seed.baseTotals.lcv),
        truck: scaled(seed.baseTotals.truck),
        bicycle: scaled(seed.baseTotals.bicycle),
      };

      const totalVehicles =
        vehicleCategoryTotals.car +
        vehicleCategoryTotals.two_wheeler +
        vehicleCategoryTotals.three_wheeler +
        vehicleCategoryTotals.bus +
        vehicleCategoryTotals.lcv +
        vehicleCategoryTotals.truck +
        vehicleCategoryTotals.bicycle;

      const congestionIdx = Number(
        Math.min(1.08, seed.baseCongestionIndex * (0.86 + slot.curve * 0.16)).toFixed(2)
      );
      const speedKmh = Number(
        Math.max(11, seed.baseSpeedKmh * (1.14 - slot.curve * 0.18)).toFixed(1)
      );

      records.push({
        observationId: `${seed.junctionId}-obs-${String(idx + 1).padStart(2, "0")}`,
        junctionId: seed.junctionId,
        intervalStart: slot.start,
        intervalEnd: slot.end,
        congestionIndex: congestionIdx,
        averageSpeedKmh: speedKmh,
        vehicleCategoryTotals,
        turningMovements: allocateTurningCounts(totalVehicles, junctionType, idx),
      });
    });
  }

  return records;
}

export const SIMULATED_DASHBOARD_DATASET: DashboardAnalyticsDataset = {
  provenance: SIMULATION_PROVENANCE,
  junctions: DEMO_JUNCTIONS,
  observations: buildDeterministicObservations(),
  forecast: {
    horizonMinutes: 30,
    isPredicted: true,
    isSimulatedBasis: true,
    availability: "illustrative",
    predictedVehiclesByJunction: Object.fromEntries(
      JUNCTION_DEMAND_SEEDS.map((s) => [s.junctionId, s.illustrativeNext30Min])
    ),
  },
};

export const UPCOMING_MODULES: readonly UpcomingModuleCard[] = [
  {
    id: "historical-traffic-trends",
    title: "Historical Traffic Trends",
    category: "Time Comparison",
    icon: "historical",
    description:
      "Compare traffic patterns across custom date ranges and multi-day peak-hour baselines.",
    keyDimensions: "Date-range selector · Multi-day comparison",
    accent: "neutral",
  },
  {
    id: "short-term-forecasting",
    title: "Forecasting",
    category: "Predictive Horizon",
    icon: "forecasting",
    description:
      "Inspect 15 to 120-minute predicted horizons paired visually against observed corridor baselines.",
    keyDimensions: "Observed (solid) vs. predicted (dashed violet)",
    accent: "forecast",
  },
  {
    id: "traffic-simulation",
    title: "Simulation",
    category: "Scenario Planning",
    icon: "simulation",
    description:
      "Run synthetic demand scenarios across normal flow, morning peak, evening peak, and heavy congestion.",
    keyDimensions: "Play, pause, reset & speed controls",
    accent: "brand",
  },
];
