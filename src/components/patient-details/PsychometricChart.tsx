/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { Instrument } from "../../utils/instruments";
import type { TrajectoryData } from "../../utils/trajectories";
import { getTrajectoryBandAtSession, isOnTrack, type Measurement } from "../../utils/trajectories";

interface SeriesPoint {
  date: string;
  rawScore: number;
  severity?: string;
}

interface PsychometricChartProps {
  instrument: Instrument;
  series: SeriesPoint[];
  /** Trajectory data for the patient's initial severity (PSI-32). */
  trajectory?: TrajectoryData | null;
}

const WIDTH = 560;
const HEIGHT = 200;
const PAD_LEFT = 34;
const PAD_RIGHT = 12;
const PAD_TOP = 12;
const PAD_BOTTOM = 26;

// Bandas de severidad: gravedad ordinal mapeada sobre la paleta de estado fija
const SEVERITY_RAMP = ["#0ca30c", "#fab219", "#ec835a", "#d03b3b"];

function severityColor(bandIndex: number, totalBands: number): string {
  if (totalBands <= 1) return SEVERITY_RAMP[0];
  const t = bandIndex / (totalBands - 1);
  const scaled = t * (SEVERITY_RAMP.length - 1);
  return SEVERITY_RAMP[Math.round(scaled)];
}

/** X position for a series index (linear mapping from 0..series.length-1 to the plot width). */
function xForSeries(seriesLength: number, i: number, padLeft: number, plotWidth: number): number {
  return padLeft + (seriesLength === 1 ? 0 : (i / (seriesLength - 1)) * plotWidth);
}

/** Y position for a score. */
function yForScore(score: number, maxY: number, padTop: number, plotHeight: number): number {
  return padTop + plotHeight - (Math.max(0, Math.min(score, maxY)) / maxY) * plotHeight;
}

/** Map series index to therapy session index (sessionIndex = seriesIndex × 4, starting at 0). */
function sessionIndexForSeriesIdx(seriesIdx: number): number {
  return seriesIdx * 4;
}

/** Gráfica de evolución de un instrumento psicométrico (PSI-18 + PSI-32):
 *  línea temporal con bandas de fondo por severidad + opcionalmente la banda de
 *  trayectoria esperada (p25–p75) superpuesta cuando se proporciona trajectory.
 *  SVG propio (sin librería). */
export default function PsychometricChart({ instrument, series, trajectory }: PsychometricChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (series.length < 2) return null;

  const maxY = instrument.maxScore;
  const plotWidth = WIDTH - PAD_LEFT - PAD_RIGHT;
  const plotHeight = HEIGHT - PAD_TOP - PAD_BOTTOM;

  const hovered = hoverIdx !== null ? series[hoverIdx] : null;

  // Compute trajectory band points if trajectory is available
  const trajectoryBand = trajectory
    ? series.map((_, i) => {
        const si = sessionIndexForSeriesIdx(i);
        return getTrajectoryBandAtSession(trajectory, si);
      })
    : null;

  // Build p75 and p25 path for the trajectory band
  const p75Path =
    trajectoryBand
      ? trajectoryBand
          .map((pt, i) => {
            const x = xForSeries(series.length, i, PAD_LEFT, plotWidth);
            const y = yForScore(pt.p75, maxY, PAD_TOP, plotHeight);
            return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
          })
          .join(" ")
      : null;

  const p25Path =
    trajectoryBand
      ? [...trajectoryBand]
          .reverse()
          .map((pt, i) => {
            // Reverse: last → first. i=0 is last point (highest x).
            const realIdx = series.length - 1 - i;
            const x = xForSeries(series.length, realIdx, PAD_LEFT, plotWidth);
            const y = yForScore(pt.p25, maxY, PAD_TOP, plotHeight);
            return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
          })
          .join(" ")
      : null;

  const trajectoryAreaPath = trajectoryBand && p75Path && p25Path ? `${p75Path} ${p25Path} Z` : null;

  // Check if on track when trajectory is available
  const trackResult =
    trajectory && trajectoryBand
      ? isOnTrack(
          series.map((p, i) => ({
            sessionIndex: sessionIndexForSeriesIdx(i),
            rawScore: p.rawScore,
            date: p.date,
          })) as Measurement[],
          trajectory
        )
      : null;

  const onTrack = trackResult?.onTrack ?? true;

  return (
    <div className="space-y-1.5">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="w-full h-auto"
        role="img"
        aria-label={`Evolución de ${instrument.acronym} a lo largo del tiempo`}
      >
        {/* Bandas de fondo por tramo de severidad */}
        {instrument.cutoffs.map((band, idx) => (
          <rect
            key={`${band.severity}-${idx}`}
            x={PAD_LEFT}
            y={yForScore(band.max, maxY, PAD_TOP, plotHeight)}
            width={plotWidth}
            height={Math.max(
              0,
              yForScore(band.min, maxY, PAD_TOP, plotHeight) -
                yForScore(band.max, maxY, PAD_TOP, plotHeight)
            )}
            fill={severityColor(idx, instrument.cutoffs.length)}
            opacity={0.1}
          />
        ))}

        {/* Banda de trayectoria esperada p25–p75 (PSI-32) */}
        {trajectoryAreaPath && (
          <path
            d={trajectoryAreaPath}
            fill="#f59e0b"
            opacity={0.1}
            stroke="none"
          />
        )}

        {/* Línea p75 de la trayectoria (PSI-32) */}
        {p75Path && (
          <path
            d={p75Path}
            fill="none"
            stroke="#f59e0b"
            strokeWidth={1.5}
            strokeDasharray="4 2"
            strokeLinejoin="round"
            strokeLinecap="round"
            opacity={0.7}
          />
        )}

        {/* Eje Y */}
        <line x1={PAD_LEFT} y1={PAD_TOP} x2={PAD_LEFT} y2={HEIGHT - PAD_BOTTOM} stroke="#c3c2b7" strokeWidth={1} />
        <line x1={PAD_LEFT} y1={HEIGHT - PAD_BOTTOM} x2={WIDTH - PAD_RIGHT} y2={HEIGHT - PAD_BOTTOM} stroke="#c3c2b7" strokeWidth={1} />
        <text x={PAD_LEFT - 4} y={PAD_TOP + 4} textAnchor="end" fontSize="9" fill="#898781">{maxY}</text>
        <text x={PAD_LEFT - 4} y={HEIGHT - PAD_BOTTOM} textAnchor="end" fontSize="9" fill="#898781">0</text>

        {/* Línea de la serie real del paciente */}
        <path
          d={
            series
              .map((p, i) => {
                const x = xForSeries(series.length, i, PAD_LEFT, plotWidth);
                const y = yForScore(p.rawScore, maxY, PAD_TOP, plotHeight);
                return `${i === 0 ? "M" : "L"} ${x.toFixed(1)} ${y.toFixed(1)}`;
              })
              .join(" ")
          }
          fill="none"
          stroke="#2a78d6"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {/* Marcadores */}
        {series.map((p, i) => {
          const x = xForSeries(series.length, i, PAD_LEFT, plotWidth);
          const y = yForScore(p.rawScore, maxY, PAD_TOP, plotHeight);
          // Color: red dot if in violation zone (trajectory)
          const isViolating =
            trajectoryBand && trajectoryBand[i] && p.rawScore >= trajectoryBand[i].p75;
          return (
            <g key={p.date}>
              <circle
                cx={x}
                cy={y}
                r={4}
                fill={isViolating ? "#ef4444" : "#2a78d6"}
                stroke="#fcfcfb"
                strokeWidth={2}
              />
              <circle
                cx={x}
                cy={y}
                r={10}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(i)}
                onMouseLeave={() => setHoverIdx(null)}
                style={{ cursor: "pointer" }}
              />
              {(i === 0 || i === series.length - 1) && (
                <text
                  x={x}
                  y={y - 8}
                  textAnchor="middle"
                  fontSize="9"
                  fill="#52514e"
                  fontWeight={600}
                >
                  {p.rawScore}
                </text>
              )}
            </g>
          );
        })}

        {/* Etiquetas de fecha */}
        <text x={xForSeries(series.length, 0, PAD_LEFT, plotWidth)} y={HEIGHT - PAD_BOTTOM + 14} textAnchor="start" fontSize="9" fill="#898781">
          {new Date(series[0].date).toLocaleDateString("es-ES")}
        </text>
        <text x={xForSeries(series.length, series.length - 1, PAD_LEFT, plotWidth)} y={HEIGHT - PAD_BOTTOM + 14} textAnchor="end" fontSize="9" fill="#898781">
          {new Date(series[series.length - 1].date).toLocaleDateString("es-ES")}
        </text>
      </svg>

      {/* Tooltip del punto en hover */}
      <div className="h-4 text-[10px] text-slate-500 dark:text-slate-400 font-mono">
        {hovered && (
          <span>
            {new Date(hovered.date).toLocaleDateString("es-ES")} — {hovered.rawScore}/{maxY}
            {hovered.severity ? ` (${hovered.severity})` : ""}
            {trackResult && !trackResult.onTrack ? " ⚠️ fuera de trayectoria" : ""}
          </span>
        )}
      </div>

      {/* Leyenda */}
      <div className="flex flex-wrap gap-x-3 gap-y-1">
        {instrument.cutoffs.map((band, idx) => (
          <span key={`${band.severity}-${idx}`} className="flex items-center gap-1 text-[9px] text-slate-500 dark:text-slate-400">
            <span
              className="inline-block w-2 h-2 rounded-sm"
              style={{ backgroundColor: severityColor(idx, instrument.cutoffs.length), opacity: 0.7 }}
            />
            {band.severity}
          </span>
        ))}
        {trajectory && (
          <span className="flex items-center gap-1 text-[9px] text-amber-600 dark:text-amber-400">
            <span className="inline-block w-2 h-2 rounded-sm bg-amber-400 opacity-70" />
            Banda esperada ({trajectory.severity})
          </span>
        )}
      </div>
    </div>
  );
}
