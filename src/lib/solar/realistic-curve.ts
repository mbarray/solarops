import type { HourlyPowerPoint } from "./daytime";
import { expectedDailyShape, isExpectedProductionHour } from "./daytime";

export interface CurvePoint {
  hour: number;
  powerKw: number;
  isFuture: boolean;
  isDaytime: boolean;
}

/** Default chart sampling — 1 point per minute */
export const CHART_STEP_MINUTES = 1;

interface CloudEvent {
  start: number;
  end: number;
  depth: number;
  sharp: boolean;
}

function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function lerpHourly(
  profile: HourlyPowerPoint[],
  hour: number,
  nowHour: number,
): number {
  if (hour > nowHour) return 0;

  const h0 = Math.floor(hour);
  const h1 = Math.min(23, h0 + 1);
  const t = hour - h0;
  const p0 = profile[h0];
  const p1 = profile[h1];
  const v0 = hourlyValue(p0, nowHour);
  const v1 = hourlyValue(p1, nowHour);
  return v0 + (v1 - v0) * t;
}

function hourlyValue(
  point: HourlyPowerPoint | undefined,
  nowHour: number,
): number {
  if (!point || point.hour > nowHour || point.isFuture) return 0;
  return point.powerKw > 0 ? point.powerKw : point.expectedKw;
}

function sampleCurvePoint(
  profile: HourlyPowerPoint[],
  hour: number,
  nowHour: number,
  clouds: CloudEvent[],
  state: { drift: number; driftTarget: number; step: number },
  rand: () => number,
  stepMinutes: number,
): CurvePoint {
  const h = Math.min(23, Math.max(0, Math.round(hour)));
  const future = hour > nowHour || (profile[h]?.isFuture ?? false);
  const shape = expectedDailyShape(hour);

  if (future || !isExpectedProductionHour(hour)) {
    return { hour, powerKw: 0, isFuture: future, isDaytime: false };
  }

  let base = lerpHourly(profile, hour, nowHour);
  if (base <= 0) {
    const peakExpected = Math.max(...profile.map((p) => p.expectedKw), 1);
    base = shape * peakExpected;
  }

  if (base <= 0) {
    return { hour, powerKw: 0, isFuture: false, isDaytime: true };
  }

  if (state.step % Math.max(4, Math.round(15 / stepMinutes)) === 0) {
    state.driftTarget = 0.88 + rand() * 0.2;
  }
  state.drift += (state.driftTarget - state.drift) * 0.25;

  const cf = cloudFactorAt(hour, clouds);
  const flicker = 0.92 + rand() * 0.14;
  const transient =
    rand() < 0.015 * (5 / stepMinutes) ? 0.55 + rand() * 0.25 : 1;

  let power = base * cf * flicker * state.drift * transient;
  power = Math.max(0, Math.round(power * 10) / 10);

  return { hour, powerKw: power, isFuture: false, isDaytime: true };
}

function cloudFactorAt(hour: number, events: CloudEvent[]): number {
  let factor = 1;
  for (const c of events) {
    if (hour < c.start || hour > c.end) continue;
    const mid = (c.start + c.end) / 2;
    const half = (c.end - c.start) / 2 || 0.01;
    const dist = Math.abs(hour - mid) / half;

    if (c.sharp) {
      const v = Math.max(0, 1 - dist);
      factor = Math.min(factor, 1 - c.depth * v * v);
    } else {
      const edge = Math.min(
        (hour - c.start) / 0.04,
        (c.end - hour) / 0.04,
        1,
      );
      factor = Math.min(factor, 1 - c.depth * edge);
    }
  }
  return factor;
}

function generateCloudField(rand: () => number): CloudEvent[] {
  const events: CloudEvent[] = [];

  const banks = 2 + Math.floor(rand() * 2);
  for (let i = 0; i < banks; i++) {
    const start = 7.5 + rand() * 10;
    const dur = 0.35 + rand() * 1.0;
    events.push({
      start,
      end: start + dur,
      depth: 0.3 + rand() * 0.35,
      sharp: false,
    });
  }

  const puffs = 18 + Math.floor(rand() * 12);
  for (let i = 0; i < puffs; i++) {
    const start = 6 + rand() * 14;
    const dur = 0.02 + rand() * 0.1;
    events.push({
      start,
      end: start + dur,
      depth: 0.2 + rand() * 0.45,
      sharp: true,
    });
  }

  return events;
}

/** High-resolution jagged PV curve — only up to `nowHour` (today so far) */
export function buildRealisticPowerCurve(
  profile: HourlyPowerPoint[],
  seed: number,
  _lat: number,
  _lng: number,
  stepMinutes = CHART_STEP_MINUTES,
  nowHour = 24,
  liveNowKw?: number,
  capacityKw?: number,
): CurvePoint[] {
  const rand = mulberry32(seed);
  const cappedNow = Math.min(Math.max(nowHour, 0), 24);
  const steps = Math.floor((24 * 60) / stepMinutes);
  const points: CurvePoint[] = [];
  const clouds = generateCloudField(rand);
  const cap =
    capacityKw != null && capacityKw > 0 ? capacityKw : Number.POSITIVE_INFINITY;

  const state = { drift: 1, driftTarget: 1, step: 0 };

  for (let i = 0; i <= steps; i++) {
    const hour = (i * stepMinutes) / 60;
    if (hour > cappedNow) break;

    const point = sampleCurvePoint(
      profile,
      hour,
      cappedNow,
      clouds,
      state,
      rand,
      stepMinutes,
    );
    point.powerKw = Math.min(point.powerKw, cap);
    points.push(point);
    state.step += 1;
  }

  if (points.length > 0) {
    const last = points[points.length - 1];
    if (last.hour < cappedNow - 1 / 120) {
      const point = sampleCurvePoint(
        profile,
        cappedNow,
        cappedNow,
        clouds,
        state,
        rand,
        stepMinutes,
      );
      point.powerKw = Math.min(point.powerKw, cap);
      points.push(point);
    }
  }

  if (liveNowKw != null && points.length > 0) {
    points[points.length - 1].powerKw = Math.max(
      0,
      Math.min(liveNowKw, cap),
    );
  }

  return points;
}

/** Y-axis max: plant capacity with modest headroom (no fixed 100 kW floor). */
export function curveMaxPower(
  points: CurvePoint[],
  capacityKw: number,
): number {
  const capacity = Math.max(1, capacityKw);
  const peak = Math.max(
    ...points.map((p) => Math.min(p.powerKw, capacity)),
    0,
  );
  const target = Math.max(capacity, peak) * 1.1;
  if (target <= 60) return Math.ceil(target / 10) * 10;
  if (target <= 150) return Math.ceil(target / 25) * 25;
  if (target <= 400) return Math.ceil(target / 50) * 50;
  return Math.ceil(target / 100) * 100;
}

/** Median power (kW) over producing samples in today's curve so far */
export function curveMedianPower(points: CurvePoint[]): number {
  const values = points
    .filter((p) => p.powerKw > 0)
    .map((p) => p.powerKw)
    .sort((a, b) => a - b);

  if (values.length === 0) return 0;

  const mid = Math.floor(values.length / 2);
  const median =
    values.length % 2 === 0
      ? (values[mid - 1] + values[mid]) / 2
      : values[mid];

  return Math.round(median * 10) / 10;
}

export function powerToChartY(
  powerKw: number,
  maxPower: number,
  height: number,
  padding = { top: 12, right: 8, bottom: 4, left: 0 },
): number {
  const plotH = height - padding.top - padding.bottom;
  const max = Math.max(1, maxPower);
  const power = Math.min(Math.max(0, powerKw), max);
  return padding.top + plotH - (power / max) * plotH;
}

/** In-memory day curve cache — keeps FR/EN locale switches from reshaping the graph. */
const DAY_CURVE_CACHE = new Map<string, CurvePoint[]>();

export function getCachedDayCurve(
  cacheKey: string,
  build: () => CurvePoint[],
): CurvePoint[] {
  const hit = DAY_CURVE_CACHE.get(cacheKey);
  if (hit) return hit;
  const curve = build();
  DAY_CURVE_CACHE.set(cacheKey, curve);
  if (DAY_CURVE_CACHE.size > 48) {
    const oldest = DAY_CURVE_CACHE.keys().next().value;
    if (oldest != null) DAY_CURVE_CACHE.delete(oldest);
  }
  return curve;
}

export function curveToPath(
  points: CurvePoint[],
  width: number,
  height: number,
  maxPower: number,
  padding = { top: 12, right: 8, bottom: 4, left: 0 },
): string {
  const plotW = width - padding.left - padding.right;
  const plotH = height - padding.top - padding.bottom;

  if (points.length === 0) return "";

  return points
    .map((p, i) => {
      const x = padding.left + (p.hour / 24) * plotW;
      const y = padding.top + plotH - (p.powerKw / maxPower) * plotH;
      return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
}

export function curveToAreaPath(
  points: CurvePoint[],
  width: number,
  height: number,
  maxPower: number,
  padding = { top: 12, right: 8, bottom: 4, left: 0 },
): string {
  if (points.length === 0) return "";

  const plotW = width - padding.left - padding.right;
  const plotH = height - padding.top - padding.bottom;
  const baseY = padding.top + plotH;
  const line = curveToPath(points, width, height, maxPower, padding);
  if (!line) return "";

  const firstHour = points[0].hour;
  const lastHour = points[points.length - 1].hour;
  const firstX = padding.left + (firstHour / 24) * plotW;
  const lastX = padding.left + (lastHour / 24) * plotW;
  return `${line} L ${lastX.toFixed(1)} ${baseY} L ${firstX.toFixed(1)} ${baseY} Z`;
}

export function powerAxisTicks(maxPower: number, count = 6): number[] {
  const max = Math.max(1, maxPower);
  return Array.from({ length: count + 1 }, (_, i) => {
    if (i === 0) return max;
    if (i === count) return 0;
    const raw = max - (i * max) / count;
    return Math.round(raw / 5) * 5;
  });
}

export function productionWindow(
  profile: HourlyPowerPoint[],
  curve?: CurvePoint[],
  nowHour = 24,
): { start: number; end: number } {
  const cappedNow = Math.min(Math.max(nowHour, 0), 24);

  if (curve && curve.length > 0) {
    const active = curve.filter((p) => p.powerKw > 0 && p.hour <= cappedNow);
    if (active.length > 0) {
      return {
        start: active[0].hour,
        end: Math.min(active[active.length - 1].hour, cappedNow),
      };
    }
  }
  const producing = profile.filter(
    (p) =>
      p.hour <= cappedNow &&
      !p.isFuture &&
      (p.isDaytime || p.expectedKw > 0 || p.powerKw > 0),
  );
  if (producing.length === 0) return { start: 6, end: Math.min(21.5, cappedNow) };
  return {
    start: Math.max(0, producing[0].hour - 0.5),
    end: Math.min(cappedNow, producing[producing.length - 1].hour + 0.5),
  };
}

export function formatSolarHour(hour: number): string {
  const h = Math.floor(hour);
  const m = Math.round((hour - h) * 60);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}
