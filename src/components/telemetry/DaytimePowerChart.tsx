"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { useRefreshInterval } from "@/components/i18n/RefreshIntervalProvider";
import {
  formatChartAxisMw,
  formatKw,
  powerUnitForScale,
} from "@/lib/utils";
import type { HourlyPowerPoint } from "@/lib/solar/daytime";
import {
  buildRealisticPowerCurve,
  CHART_STEP_MINUTES,
  curveMaxPower,
  curveMedianPower,
  curveToAreaPath,
  curveToPath,
  formatSolarHour,
  getCachedDayCurve,
  powerAxisTicks,
  powerToChartY,
  productionWindow,
} from "@/lib/solar/realistic-curve";
import { moroccoCalendarDay, moroccoLocalHour } from "@/lib/solar/morocco-time";

const W = 1000;
const H = 360;
const PAD = { top: 28, right: 20, bottom: 16, left: 0 };
const PLOT_H = H - PAD.top - PAD.bottom;
/** Keep SVG and Y-axis column on the same CSS height. */
const CHART_CSS_H = "24rem"; // h-96

function normalizeChartHour(hour: number): number {
  return ((hour % 24) + 24) % 24;
}

function profileFingerprint(profile: HourlyPowerPoint[]): string {
  if (profile.length === 0) return "0";
  const mid = profile[Math.floor(profile.length / 2)];
  const last = profile[profile.length - 1];
  return [
    profile.length,
    profile[0]?.powerKw ?? 0,
    mid?.powerKw ?? 0,
    last?.powerKw ?? 0,
    profile[0]?.expectedKw ?? 0,
  ].join(":");
}

export function DaytimePowerChart({
  profile,
  capacityKw,
  stationId,
  lat,
  lng,
  liveNowKw,
}: {
  profile: HourlyPowerPoint[];
  capacityKw: number;
  stationId: number;
  lat: number;
  lng: number;
  liveNowKw?: number;
}) {
  const { messages, t } = useLocale();
  const { intervalMs } = useRefreshInterval();
  const [nowHour, setNowHour] = useState(() =>
    normalizeChartHour(moroccoLocalHour()),
  );

  useEffect(() => {
    const tick = () => setNowHour(normalizeChartHour(moroccoLocalHour()));
    tick();
    const id = window.setInterval(tick, intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);

  const dayKey = moroccoCalendarDay();
  const seed = useMemo(() => {
    let h = 0;
    for (let i = 0; i < dayKey.length; i++) {
      h = (h * 31 + dayKey.charCodeAt(i)) | 0;
    }
    return (stationId * 9973 + h) | 0;
  }, [stationId, dayKey]);

  const profileKey = profileFingerprint(profile);

  // Full-day curve is cached — locale switch / refresh must not reshape it.
  const fullDayCurve = useMemo(
    () =>
      getCachedDayCurve(
        `${stationId}|${dayKey}|${seed}|${capacityKw}|${profileKey}`,
        () =>
          buildRealisticPowerCurve(
            profile,
            seed,
            lat,
            lng,
            CHART_STEP_MINUTES,
            24,
            undefined,
            capacityKw,
          ),
      ),
    [stationId, dayKey, seed, capacityKw, profileKey, profile, lat, lng],
  );

  const maxPower = useMemo(
    () => curveMaxPower(fullDayCurve, capacityKw),
    [fullDayCurve, capacityKw],
  );

  // Display curve trimmed to "now"; stats (peak/median) use the full day.
  const curve = useMemo(() => {
    const trimmed = fullDayCurve
      .filter((p) => p.hour <= nowHour + 1e-6)
      .map((p) => ({ ...p }));
    if (liveNowKw != null && trimmed.length > 0) {
      const tip = trimmed[trimmed.length - 1]!;
      tip.powerKw = Math.max(0, Math.min(liveNowKw, capacityKw));
    }
    return trimmed;
  }, [fullDayCurve, nowHour, liveNowKw, capacityKw]);

  const fillId = `powerFill-${stationId}`;

  const areaPath = useMemo(
    () => curveToAreaPath(curve, W, H, maxPower, PAD),
    [curve, maxPower],
  );

  const linePath = useMemo(
    () => curveToPath(curve, W, H, maxPower, PAD),
    [curve, maxPower],
  );

  const yTicks = powerAxisTicks(maxPower);
  const plotW = W - PAD.left - PAD.right;
  const nowX = PAD.left + (Math.min(nowHour, 24) / 24) * plotW;

  const { start: startHour, end: endHour } = productionWindow(
    profile,
    fullDayCurve,
    nowHour,
  );

  const peakPoint = useMemo(() => {
    return fullDayCurve.reduce(
      (best, p) => (p.powerKw > best.powerKw ? p : best),
      fullDayCurve[0] ?? { hour: 0, powerKw: 0, isFuture: false, isDaytime: false },
    );
  }, [fullDayCurve]);

  const medianPower = useMemo(
    () => curveMedianPower(fullDayCurve),
    [fullDayCurve],
  );

  const medianY = powerToChartY(medianPower, maxPower, H, PAD);
  const medianLabelY = Math.min(
    Math.max(PAD.top + 12, medianY - 6),
    PAD.top + PLOT_H - 4,
  );
  const curveEndX =
    curve.length > 0
      ? PAD.left + (curve[curve.length - 1]!.hour / 24) * plotW
      : PAD.left;

  const solarEndX = (endHour / 24) * W;
  const nightAfterSolarX = Math.max(solarEndX, nowX);

  return (
    <div className="rounded-xl border border-slate-800 bg-slate-900/50 p-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-medium text-white">{messages.chart.title}</h2>
          <p className="mt-1 text-xs text-slate-500">
            {t("chart", "subtitle", {
              peak: formatKw(peakPoint.powerKw),
              median: formatKw(medianPower),
            })}
          </p>
        </div>
        <span className="text-xs text-slate-500">
          {t("chart", "solarWindow", {
            start: formatSolarHour(startHour),
            end: formatSolarHour(Math.min(endHour, nowHour)),
          })}
        </span>
      </div>

      <div className="mt-4 flex gap-2">
        {/* Y labels share the SVG height and use the same viewBox math */}
        <div
          className="relative w-10 shrink-0 text-end text-[10px] tabular-nums text-slate-500"
          style={{ height: CHART_CSS_H }}
        >
          {yTicks.map((tick) => {
            const y = powerToChartY(tick, maxPower, H, PAD);
            const topPct = (y / H) * 100;
            return (
              <span
                key={`yt-${tick}`}
                className="absolute right-0 -translate-y-1/2"
                style={{ top: `${topPct}%` }}
              >
                {formatChartAxisMw(tick)}
              </span>
            );
          })}
        </div>

        <div className="min-w-0 flex-1" dir="ltr">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="w-full"
            style={{ height: CHART_CSS_H }}
            preserveAspectRatio="none"
            role="img"
            aria-label={messages.chart.ariaLabel}
          >
            <defs>
              <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.75" />
                <stop offset="45%" stopColor="#f59e0b" stopOpacity="0.55" />
                <stop offset="100%" stopColor="#d97706" stopOpacity="0.08" />
              </linearGradient>
            </defs>

            {yTicks.map((tick) => {
              const y = powerToChartY(tick, maxPower, H, PAD);
              return (
                <line
                  key={`grid-${tick}`}
                  x1={PAD.left}
                  y1={y}
                  x2={W - PAD.right}
                  y2={y}
                  stroke="#475569"
                  strokeWidth="1"
                  strokeDasharray={tick === 0 ? "0" : "3 5"}
                  opacity="0.6"
                />
              );
            })}

            <rect
              x={0}
              y={PAD.top}
              width={Math.max(0, (startHour / 24) * W)}
              height={PLOT_H}
              fill="#020617"
              opacity="0.65"
            />

            {nightAfterSolarX < W - PAD.right && (
              <rect
                x={nightAfterSolarX}
                y={PAD.top}
                width={Math.max(0, W - PAD.right - nightAfterSolarX)}
                height={PLOT_H}
                fill="#020617"
                opacity="0.65"
              />
            )}

            {nowX < W - PAD.right && (
              <rect
                x={nowX}
                y={PAD.top}
                width={Math.max(0, W - PAD.right - nowX)}
                height={PLOT_H}
                fill="#0f172a"
                opacity="0.35"
              />
            )}

            <path d={areaPath} fill={`url(#${fillId})`} stroke="none" />

            {linePath && (
              <path
                d={linePath}
                fill="none"
                stroke="#fbbf24"
                strokeWidth="1.25"
                strokeLinejoin="round"
                strokeLinecap="round"
                opacity="0.9"
              />
            )}

            {medianPower > 0 && (
              <>
                <line
                  x1={PAD.left}
                  y1={medianY}
                  x2={Math.max(curveEndX, PAD.left + 80)}
                  y2={medianY}
                  stroke="#38bdf8"
                  strokeWidth="1.5"
                  strokeDasharray="8 5"
                  opacity="0.95"
                />
                <text
                  x={PAD.left + 8}
                  y={medianLabelY}
                  fill="#7dd3fc"
                  fontSize="11"
                  fontFamily="ui-sans-serif, system-ui, sans-serif"
                >
                  {messages.chart.legendMedian} · {formatKw(medianPower)}
                </text>
              </>
            )}

            <line
              x1={nowX}
              y1={PAD.top - 4}
              x2={nowX}
              y2={PAD.top + PLOT_H}
              stroke="#fde68a"
              strokeWidth="1.5"
              strokeDasharray="4 3"
            />
            <circle cx={nowX} cy={PAD.top - 2} r="4" fill="#fde68a" />
          </svg>

          <div className="mt-1 grid grid-cols-12 text-[9px] tabular-nums text-slate-500">
            {[
              "00:00",
              "03:00",
              "06:00",
              "08:00",
              "10:00",
              "12:00",
              "14:00",
              "16:00",
              "18:00",
              "20:00",
              "22:00",
              "24:00",
            ].map((time) => (
              <span key={time} className="text-center">
                {time}
              </span>
            ))}
          </div>
          <p className="mt-0.5 text-center text-[10px] text-slate-600">
            {messages.chart.timeAxis} · {powerUnitForScale(maxPower)}
          </p>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-500">
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-5 rounded-sm bg-amber-500/70" />
          {messages.chart.legendPv}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-slate-950/80" />
          {messages.chart.legendNight}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-px w-4 border-t border-dashed border-sky-400" />
          {messages.chart.legendMedian}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-px w-4 border-t border-dashed border-yellow-200" />
          {messages.chart.legendNow}
        </span>
      </div>
    </div>
  );
}
