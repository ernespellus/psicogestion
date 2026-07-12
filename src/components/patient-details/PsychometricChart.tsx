/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { Instrument } from "../../utils/instruments";

interface SeriesPoint {
  date: string;
  rawScore: number;
  severity?: string;
}

interface PsychometricChartProps {
  instrument: Instrument;
  series: SeriesPoint[];
}

const WIDTH = 560;
const HEIGHT = 200;
const PAD_LEFT = 34;
const PAD_RIGHT = 12;
const PAD_TOP = 12;
const PAD_BOTTOM = 26;

// Bandas de severidad: gravedad ordinal mapeada sobre la paleta de estado fija
// (good -> warning -> serious -> critical), nunca colores categóricos nuevos.
const SEVERITY_RAMP = ["#0ca30c", "#fab219", "#ec835a", "#d03b3b"];

function severityColor(bandIndex: number, totalBands: number): string {
  if (totalBands <= 1) return SEVERITY_RAMP[0];
  const t = bandIndex / (totalBands - 1);
  const scaled = t * (SEVERITY_RAMP.length - 1);
  return SEVERITY_RAMP[Math.round(scaled)];
}

/** Gráfica de evolución de un instrumento psicométrico (PSI-18): línea temporal
 * con bandas de fondo por tramo de severidad. SVG propio (sin librería). */
export default function PsychometricChart({ instrument, series }: PsychometricChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  if (series.length < 2) return null;

  const maxY = instrument.maxScore;
  const plotWidth = WIDTH - PAD_LEFT - PAD_RIGHT;
  const plotHeight = HEIGHT - PAD_TOP - PAD_BOTTOM;

  const xFor = (i: number) => PAD_LEFT + (series.length === 1 ? 0 : (i / (series.length - 1)) * plotWidth);
  const yFor = (score: number) => PAD_TOP + plotHeight - (Math.max(0, Math.min(score, maxY)) / maxY) * plotHeight;

  const linePath = series
    .map((p, i) => `${i === 0 ? "M" : "L"} ${xFor(i).toFixed(1)} ${yFor(p.rawScore).toFixed(1)}`)
    .join(" ");

  const hovered = hoverIdx !== null ? series[hoverIdx] : null;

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
            y={yFor(band.max)}
            width={plotWidth}
            height={Math.max(0, yFor(band.min) - yFor(band.max))}
            fill={severityColor(idx, instrument.cutoffs.length)}
            opacity={0.1}
          />
        ))}

        {/* Eje Y (hairline) */}
        <line x1={PAD_LEFT} y1={PAD_TOP} x2={PAD_LEFT} y2={HEIGHT - PAD_BOTTOM} stroke="#c3c2b7" strokeWidth={1} />
        <line x1={PAD_LEFT} y1={HEIGHT - PAD_BOTTOM} x2={WIDTH - PAD_RIGHT} y2={HEIGHT - PAD_BOTTOM} stroke="#c3c2b7" strokeWidth={1} />
        <text x={PAD_LEFT - 4} y={PAD_TOP + 4} textAnchor="end" fontSize="9" fill="#898781">{maxY}</text>
        <text x={PAD_LEFT - 4} y={HEIGHT - PAD_BOTTOM} textAnchor="end" fontSize="9" fill="#898781">0</text>

        {/* Línea de la serie */}
        <path d={linePath} fill="none" stroke="#2a78d6" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />

        {/* Marcadores (con anillo en color de superficie) + hit target de hover */}
        {series.map((p, i) => (
          <g key={p.date}>
            <circle cx={xFor(i)} cy={yFor(p.rawScore)} r={4} fill="#2a78d6" stroke="#fcfcfb" strokeWidth={2} />
            <circle
              cx={xFor(i)}
              cy={yFor(p.rawScore)}
              r={10}
              fill="transparent"
              onMouseEnter={() => setHoverIdx(i)}
              onMouseLeave={() => setHoverIdx(null)}
              style={{ cursor: "pointer" }}
            />
            {(i === 0 || i === series.length - 1) && (
              <text x={xFor(i)} y={yFor(p.rawScore) - 8} textAnchor="middle" fontSize="9" fill="#52514e" fontWeight={600}>
                {p.rawScore}
              </text>
            )}
          </g>
        ))}

        {/* Etiquetas de fecha (primera y última, para no saturar) */}
        <text x={xFor(0)} y={HEIGHT - PAD_BOTTOM + 14} textAnchor="start" fontSize="9" fill="#898781">
          {new Date(series[0].date).toLocaleDateString("es-ES")}
        </text>
        <text x={xFor(series.length - 1)} y={HEIGHT - PAD_BOTTOM + 14} textAnchor="end" fontSize="9" fill="#898781">
          {new Date(series[series.length - 1].date).toLocaleDateString("es-ES")}
        </text>
      </svg>

      {/* Tooltip del punto en hover */}
      <div className="h-4 text-[10px] text-slate-500 dark:text-slate-400 font-mono">
        {hovered && (
          <span>
            {new Date(hovered.date).toLocaleDateString("es-ES")} — {hovered.rawScore}/{maxY}
            {hovered.severity ? ` (${hovered.severity})` : ""}
          </span>
        )}
      </div>

      {/* Leyenda de tramos de severidad */}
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
      </div>
    </div>
  );
}
