"use client";

import { useEffect, useMemo, useState } from "react";
import { useLocale } from "@/components/i18n/LocaleProvider";
import { useRefreshInterval } from "@/components/i18n/RefreshIntervalProvider";
import { formatChartAxisMw, formatMw } from "@/lib/utils";
import type { HourlyPowerPoint } from "@/lib/solar/daytime";
import {
  buildRealisticPowerCurve,
  CHART_STEP_MINUTES,
  curveMaxPower,
  curveMedianPower,
  curveToAreaPath,
  curveToPath,
  formatSolarHour,
  powerAxisTicks,
  powerToChartY,
  productionWindow,
} from "@/lib/solar/realistic-curve";
import { moroccoLocalHour } from "@/lib/solar/morocco-time";

const W = 1000;
const H = 360;
const PAD = { top: 24, right: 20, bottom: 16, left: 0 };
const PLOT_H = H - PAD.top - PAD.bottom;

function normalizeChartHour(hour: number): number {
  return ((hour % 24) + 24) % 24;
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
  const [nowHour, setNowHour] = useState(() => normalizeChartHour(moroccoLocalHour()));

  useEffect(() => {
    const tick = () => setNowHour(normalizeChartHour(moroccoLocalHour()));
    tick();
    const id = window.setInterval(tick, intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);

  const seed = useMemo(() => {
    const day = new Date().toDateString();
    let h = 0;
    for (let i = 0; i < day.length; i++) h = (h * 31 + day.charCodeAt(i)) | 0;
    return (stationId * 9973 + h) | 0;
  }, [stationId]);

  const curve = useMemo(
    () =>
      buildRealisticPowerCurve(
        profile,
        seed,
        lat,
        lng,
        CHART_STEP_MINUTES,
        nowHour,
        liveNowKw,
      ),
    [profile, seed, lat, lng, nowHour, liveNowKw],
  );

  const maxPower = useMemo(
    () => curveMaxPower(curve, capacityKw),
    [curve, capacityKw],
  );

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
    curve,
    nowHour,
  );

  const peakPoint = curve.reduce(
    (best, p) => (p.powerKw > best.powerKw ? p : best),
    curve[0] ?? { hour: 0, powerKw: 0 },
  );

  const medianPower = useMemo(() => curveMedianPower(curve), [curve]);

  const medianY = powerToChartY(medianPower, maxPower, H, PAD);
  const curveEndX =
    curve.length > 0
      ? PAD.left + (curve[curve.length - 1].hour / 24) * plotW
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
              peak: formatMw(peakPoint.powerKw),
              median: formatMw(medianPower),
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

      <div className="mt-4 flex gap-3">
        <div
          className="flex shrink-0 flex-col justify-between text-end text-[10px] tabular-nums text-slate-500"
          style={{ height: PLOT_H, paddingTop: PAD.top, paddingBottom: PAD.bottom }}
        >
          {yTicks.map((tick) => (
            <span key={tick}>{formatChartAxisMw(tick)}</span>
          ))}
        </div>

        <div className="min-w-0 flex-1" dir="ltr">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="h-96 w-full"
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

            {yTicks.map((tick, i) => {
              const y = PAD.top + (i / (yTicks.length - 1)) * PLOT_H;
              return (
                <line
                  key={tick}
                  x1={PAD.left}
                  y1={y}
                  x2={W - PAD.right}
                  y2={y}
                  stroke="#475569"
                  strokeWidth="1"
                  strokeDasharray={i === yTicks.length - 1 ? "0" : "3 5"}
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
                  x2={curveEndX}
                  y2={medianY}
                  stroke="#38bdf8"
                  strokeWidth="1.5"
                  strokeDasharray="8 5"
                  opacity="0.9"
                />
                <text
                  x={PAD.left + 6}
                  y={medianY - 5}
                  fill="#7dd3fc"
                  fontSize="10"
                  fontFamily="system-ui, sans-serif"
                >
                  {messages.chart.legendMedian} · {formatMw(medianPower)}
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
            {messages.chart.timeAxis} · MW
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
