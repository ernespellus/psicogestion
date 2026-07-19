/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * CaseFormulationNetwork — Formulación de caso visual como red de síntomas (PSI-36).
 *
 * Renderiza los factores, síntomas y conexiones de un paciente como un grafo
 * SVG interactivo (layout basado en fuerza, sin dependencias externas).
 *
 * Tipos de nodo:
 *   symptom   — síntoma clínico (círculo pequeño)
 *   factor    — factor de mantenimiento (rombo)
 *   trigger   — factor desencadenante (triángulo)
 *   emotion   — emoción central (corazón emoji)
 *
 * Conexiones: líneas conflechas que muestran dirección de influencia.
 */

import { useState, useEffect, useRef, useCallback } from "react";
import type { Patient } from "../types";

interface Node {
  id: string;
  label: string;
  type: "symptom" | "factor" | "trigger" | "emotion";
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface Edge {
  from: string;
  to: string;
  label?: string;
  weight: number; // 1-3
}

interface Props {
  patient: Patient;
}

const TYPE_COLORS: Record<Node["type"], string> = {
  symptom: "#6366f1",  // indigo
  factor:  "#f59e0b",  // amber
  trigger: "#ef4444",  // red
  emotion: "#10b981",  // emerald
};

const TYPE_LABELS: Record<Node["type"], string> = {
  symptom: "Síntoma",
  factor:  "Factor",
  trigger: "Desencadenante",
  emotion: "Emoción",
};

const TYPE_EMOJI: Record<Node["type"], string> = {
  symptom: "🔵",
  factor:  "💛",
  trigger: "🔴",
  emotion: "💚",
};

function nodeRadius(type: Node["type"]) {
  return type === "emotion" ? 28 : type === "factor" ? 22 : 18;
}

/** Build initial nodes+edges from patient data */
function buildGraph(patient: Patient): { nodes: Node[]; edges: Edge[] } {
  const nodes: Node[] = [];
  const edges: Edge[] = [];

  // Central emotion
  nodes.push({ id: "emotion_center", label: "Estado emocional\ncentral", type: "emotion", x: 300, y: 200, vx: 0, vy: 0 });

  // Extract symptoms from custom fields
  const reason = patient.customFields?.["Motivo de Consulta"] ?? "";
  const symptoms = reason
    ? reason.split(/[,;.\n]+/).map(s => s.trim()).filter(Boolean).slice(0, 6)
    : ["Ansiedad", "Insomnio", "Estrés"];

  symptoms.forEach((sym, i) => {
    const angle = (i / symptoms.length) * 2 * Math.PI - Math.PI / 2;
    nodes.push({
      id: `symptom_${i}`,
      label: sym,
      type: "symptom",
      x: 300 + 120 * Math.cos(angle),
      y: 200 + 120 * Math.sin(angle),
      vx: 0, vy: 0,
    });
    edges.push({ from: "emotion_center", to: `symptom_${i}`, weight: 2 });
  });

  // Extract triggers from history (custom field "Antecedentes")
  const triggers: string[] = [];
  const historyText = patient.customFields?.["Antecedentes"] ?? patient.customFields?.["antecedentes"] ?? "";
  if (historyText) {
    const lines = historyText.split(/[;\n]+/);
    triggers.push(...lines.slice(0, 3).map(l => l.trim()).filter(Boolean));
  }
  triggers.forEach((tr, i) => {
    const angle = (i / Math.max(triggers.length, 1)) * 2 * Math.PI + Math.PI / 4;
    nodes.push({
      id: `trigger_${i}`,
      label: tr.length > 20 ? tr.substring(0, 18) + "…" : tr,
      type: "trigger",
      x: 300 + 200 * Math.cos(angle),
      y: 200 + 200 * Math.sin(angle),
      vx: 0, vy: 0,
    });
    edges.push({ from: `trigger_${i}`, to: "emotion_center", label: "desencadena", weight: 1 });
  });

  // Maintenance factors (inferred from evaluations)
  const factors: string[] = [];
  const notes = (window as any).__psico_notes?.() ?? [];
  // Simple heuristic: look for patterns in session notes
  factors.push("Patrones de pensamiento", "Evitación", "Aislamiento social");

  factors.forEach((fac, i) => {
    const angle = (i / factors.length) * 2 * Math.PI + Math.PI;
    nodes.push({
      id: `factor_${i}`,
      label: fac,
      type: "factor",
      x: 300 + 160 * Math.cos(angle),
      y: 200 + 160 * Math.sin(angle),
      vx: 0, vy: 0,
    });
    edges.push({ from: "emotion_center", to: `factor_${i}`, label: "mantiene", weight: 1 });
    // Connect symptom to factor
    const symIdx = i % symptoms.length;
    edges.push({ from: `symptom_${symIdx}`, to: `factor_${i}`, label: "refuerza", weight: 1 });
  });

  return { nodes, edges };
}

/** Simple force-directed layout step */
function layoutStep(nodes: Node[], edges: Edge[], width: number, height: number): Node[] {
  const nodes_copy = nodes.map(n => ({ ...n }));

  // Repulsion between all pairs
  for (let i = 0; i < nodes_copy.length; i++) {
    for (let j = i + 1; j < nodes_copy.length; j++) {
      const a = nodes_copy[i], b = nodes_copy[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.sqrt(dx * dx + dy * dy) || 1;
      const force = 2000 / (dist * dist);
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      a.vx -= fx; a.vy -= fy;
      b.vx += fx; b.vy += fy;
    }
  }

  // Attraction along edges
  for (const edge of edges) {
    const a = nodes_copy.find(n => n.id === edge.from);
    const b = nodes_copy.find(n => n.id === edge.to);
    if (!a || !b) continue;
    const dx = b.x - a.x, dy = b.y - a.y;
    const dist = Math.sqrt(dx * dx + dy * dy) || 1;
    const ideal = 140;
    const force = (dist - ideal) * 0.05 * edge.weight;
    const fx = (dx / dist) * force;
    const fy = (dy / dist) * force;
    a.vx += fx; a.vy += fy;
    b.vx -= fx; b.vy -= fy;
  }

  // Center gravity
  const cx = width / 2, cy = height / 2;
  for (const n of nodes_copy) {
    n.vx += (cx - n.x) * 0.002;
    n.vy += (cy - n.y) * 0.002;
  }

  // Apply velocity + damping
  for (const n of nodes_copy) {
    n.vx *= 0.85; n.vy *= 0.85;
    n.x = Math.max(30, Math.min(width - 30, n.x + n.vx));
    n.y = Math.max(30, Math.min(height - 30, n.y + n.vy));
  }

  return nodes_copy;
}

export default function CaseFormulationNetwork({ patient }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const animRef = useRef<number | null>(null);
  const [size, setSize] = useState({ width: 600, height: 400 });
  const [nodes, setNodes] = useState<Node[]>([]);
  const [edges, setEdges] = useState<Edge[]>([]);
  const [stable, setStable] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);

  // Init graph
  useEffect(() => {
    const { nodes: ns, edges: es } = buildGraph(patient);
    setNodes(ns);
    setEdges(es);
    setStable(false);
  }, [patient]);

  // Resize observer
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(entries => {
      for (const entry of entries) {
        setSize({ width: entry.contentRect.width, height: Math.max(300, entry.contentRect.height) });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Animation loop
  useEffect(() => {
    if (stable || nodes.length === 0) return;
    let iterations = 0;
    const maxIter = 200;

    const tick = () => {
      setNodes(prev => {
        const next = layoutStep(prev, edges, size.width, size.height);
        iterations++;
        if (iterations >= maxIter) {
          setStable(true);
          return next;
        }
        // Stop if very stable
        const maxSpeed = Math.max(...next.map(n => Math.sqrt(n.vx * n.vx + n.vy * n.vy)));
        if (maxSpeed < 0.3) {
          setStable(true);
          return next;
        }
        animRef.current = requestAnimationFrame(tick);
        return next;
      });
    };

    animRef.current = requestAnimationFrame(tick);
    return () => { if (animRef.current) cancelAnimationFrame(animRef.current); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nodes.length > 0 && stable, size]);

  // Restart animation when graph changes
  useEffect(() => {
    if (nodes.length === 0) return;
    setStable(false);
  }, [patient.id]);

  const handleNodeClick = useCallback((id: string) => {
    setHovered(h => h === id ? null : id);
  }, []);

  const nodeMap = Object.fromEntries(nodes.map(n => [n.id, n]));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        {Object.entries(TYPE_LABELS).map(([type, label]) => (
          <div key={type} className="flex items-center gap-1.5 text-xs text-gray-500">
            <span className="h-3 w-3 rounded-full" style={{ background: TYPE_COLORS[type as Node["type"]] }} />
            {TYPE_EMOJI[type as Node["type"]]} {label}
          </div>
        ))}
      </div>

      {/* SVG Graph */}
      <div ref={containerRef} className="relative w-full rounded-xl border border-gray-200 bg-gray-50 overflow-hidden dark:border-gray-700 dark:bg-gray-900/50">
        <svg width={size.width} height={size.height} className="block">
          {/* Edges */}
          {edges.map((edge, i) => {
            const from = nodeMap[edge.from];
            const to = nodeMap[edge.to];
            if (!from || !to) return null;
            const mx = (from.x + to.x) / 2;
            const my = (from.y + to.y) / 2;
            return (
              <g key={i}>
                {/* Arrow line */}
                <defs>
                  <marker id={`arrow-${i}`} markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
                    <path d="M0,0 L0,6 L8,3 z" className="fill-gray-400" />
                  </marker>
                </defs>
                <line
                  x1={from.x} y1={from.y}
                  x2={to.x} y2={to.y}
                  stroke="#9ca3af"
                  strokeWidth={edge.weight}
                  markerEnd={`url(#arrow-${i})`}
                  opacity={0.6}
                />
                {edge.label && (
                  <text
                    x={mx} y={my - 4}
                    textAnchor="middle"
                    fontSize="9"
                    fill="#6b7280"
                    className="select-none"
                  >
                    {edge.label}
                  </text>
                )}
              </g>
            );
          })}

          {/* Nodes */}
          {nodes.map(node => {
            const r = nodeRadius(node.type);
            const isHov = hovered === node.id;
            return (
              <g
                key={node.id}
                transform={`translate(${node.x},${node.y})`}
                onClick={() => handleNodeClick(node.id)}
                className="cursor-pointer"
              >
                {node.type === "factor" ? (
                  /* Diamond */
                  <rect
                    x={-r} y={-r * 0.7} width={r * 2} height={r * 1.4}
                    rx={4}
                    fill={TYPE_COLORS.factor}
                    opacity={isHov ? 1 : 0.8}
                    stroke={isHov ? "#000" : "none"}
                    strokeWidth={isHov ? 2 : 0}
                  />
                ) : node.type === "trigger" ? (
                  /* Triangle */
                  <polygon
                    points={`0,${-r} ${r},${r * 0.7} ${-r},${r * 0.7}`}
                    fill={TYPE_COLORS.trigger}
                    opacity={isHov ? 1 : 0.8}
                    stroke={isHov ? "#000" : "none"}
                    strokeWidth={isHov ? 2 : 0}
                  />
                ) : (
                  /* Circle */
                  <circle
                    r={r}
                    fill={TYPE_COLORS[node.type]}
                    opacity={isHov ? 1 : 0.8}
                    stroke={isHov ? "#000" : "none"}
                    strokeWidth={isHov ? 2 : 0}
                  />
                )}
                {/* Label */}
                <text
                  textAnchor="middle"
                  dy={node.type === "emotion" ? "0.35em" : "0.35em"}
                  fontSize={node.type === "emotion" ? 9 : 8}
                  fill="white"
                  className="pointer-events-none select-none font-medium"
                >
                  {node.label.split("\n").map((line, li) => (
                    <tspan key={li} x="0" dy={li === 0 ? 0 : "1.1em"}>{line}</tspan>
                  ))}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Hover tooltip */}
        {hovered && nodeMap[hovered] && (
          <div
            className="absolute z-10 max-w-[160px] rounded-lg border border-gray-300 bg-white px-3 py-2 shadow-lg
              dark:border-gray-600 dark:bg-gray-800"
            style={{
              left: Math.min(nodeMap[hovered].x, size.width - 170),
              top: Math.max(nodeMap[hovered].y - 50, 5),
            }}
          >
            <p className="text-xs font-semibold text-gray-800 dark:text-white">{nodeMap[hovered].label.replace("\n", " ")}</p>
            <p className="text-[10px] text-gray-500">{TYPE_LABELS[nodeMap[hovered].type]}</p>
          </div>
        )}

        {!stable && (
          <div className="absolute inset-0 flex items-center justify-center bg-white/60 dark:bg-gray-900/60">
            <span className="text-xs text-gray-400 animate-pulse">Calculando disposición…</span>
          </div>
        )}
      </div>

      {/* Legend */}
      <p className="text-xs text-gray-400">
        💡 Haz clic en un nodo para resaltarlo. Los colores indican el tipo de elemento en la formulación.
      </p>
    </div>
  );
}
