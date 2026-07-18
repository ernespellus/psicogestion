/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Search,
  Users,
  CalendarPlus,
  FileText,
  DollarSign,
  X,
  Command,
  ArrowUp,
  ArrowDown,
  CornerDownLeft,
  LayoutDashboard,
  Calendar,
} from "lucide-react";
import { localDB } from "../utils/localDB";
import { Patient } from "../types";

interface CommandPaletteProps {
  /** Triggered when the user selects a patient to navigate to */
  onNavigateToPatient: (patientId: string) => void;
  /** Triggered when user wants to create an appointment */
  onCreateAppointment: (patientId?: string) => void;
  /** Triggered when user wants to create a clinical note */
  onCreateNote: (patientId?: string) => void;
  /** Triggered when user wants to create an invoice */
  onCreateInvoice: (patientId?: string) => void;
  /** Callback to close the palette */
  onClose: () => void;
  /** Whether the palette is open */
  isOpen: boolean;
  /** Current active tab in App (used for contextual suggestions) */
  activeTab: string;
}

type ActionType = "nav-patient" | "create-appointment" | "create-note" | "create-invoice" | "nav-tab";

interface CommandItem {
  id: string;
  type: ActionType;
  label: string;
  sublabel?: string;
  icon: React.ReactNode;
  patientId?: string;
  keywords: string[];
}

const QUICK_ACTIONS: CommandItem[] = [
  {
    id: "nav-dashboard",
    type: "nav-tab",
    label: "Ir a Panel",
    sublabel: "Dashboard principal",
    icon: <LayoutDashboard className="h-4 w-4" />,
    keywords: ["panel", "dashboard", "home", "inicio"],
  },
  {
    id: "nav-agenda",
    type: "nav-tab",
    label: "Ir a Agenda",
    sublabel: "Calendario y citas",
    icon: <Calendar className="h-4 w-4" />,
    keywords: ["agenda", "calendario", "citas", "cita"],
  },
  {
    id: "create-appointment",
    type: "create-appointment",
    label: "Nueva cita",
    sublabel: "Crear una cita desde cualquier vista",
    icon: <CalendarPlus className="h-4 w-4" />,
    keywords: ["cita", "nueva", "crear", "appointment", "schedule"],
  },
  {
    id: "create-note",
    type: "create-note",
    label: "Nueva nota clínica",
    sublabel: "Redactar nota tras sesión",
    icon: <FileText className="h-4 w-4" />,
    keywords: ["nota", "clínica", "nota clínica", "redactar", "note"],
  },
  {
    id: "create-invoice",
    type: "create-invoice",
    label: "Nueva factura",
    sublabel: "Emitir factura",
    icon: <DollarSign className="h-4 w-4" />,
    keywords: ["factura", "facturación", "invoice", "cobro"],
  },
];

function scoreMatch(query: string, text: string): number {
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  if (t === q) return 100;
  if (t.startsWith(q)) return 80;
  if (t.includes(q)) return 60;
  // fuzzy: all query chars appear in order
  let qi = 0;
  for (let i = 0; i < t.length && qi < q.length; i++) {
    if (t[i] === q[qi]) qi++;
  }
  if (qi === q.length) return 40;
  return 0;
}

export default function CommandPalette({
  onNavigateToPatient,
  onCreateAppointment,
  onCreateNote,
  onCreateInvoice,
  onClose,
  isOpen,
  activeTab,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);

  // Load patients once when opened
  const [patients, setPatients] = useState<Patient[]>([]);
  useEffect(() => {
    if (isOpen) {
      setPatients(localDB.getPatients());
      setQuery("");
      setActiveIndex(0);
      // Focus input after paint
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [isOpen]);

  const allItems = React.useMemo((): CommandItem[] => {
    const queryLower = query.toLowerCase().trim();
    const patientItems: CommandItem[] = patients.map((p) => ({
      id: `patient-${p.id}`,
      type: "nav-patient" as const,
      label: p.name,
      sublabel: p.dni ? `DNI ${p.dni}` : undefined,
      icon: <Users className="h-4 w-4" />,
      patientId: p.id,
      keywords: [p.name.toLowerCase(), p.dni || "", p.email || ""],
    }));

    if (!queryLower) {
      // Show quick actions + first 5 patients
      return [
        ...QUICK_ACTIONS,
        ...patientItems.slice(0, 5),
      ];
    }

    const scored = [
      ...QUICK_ACTIONS.map((a) => ({
        item: a,
        score: Math.max(
          scoreMatch(queryLower, a.label),
          ...a.keywords.map((k) => scoreMatch(queryLower, k)),
        ),
      })),
      ...patientItems.map((p) => ({
        item: p,
        score: Math.max(
          scoreMatch(queryLower, p.label),
          ...p.keywords.map((k) => scoreMatch(queryLower, k)),
        ),
      })),
    ];

    return scored
      .filter((s) => s.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((s) => s.item);
  }, [query, patients]);

  // Reset active index when results change
  useEffect(() => {
    setActiveIndex(0);
  }, [allItems.length]);

  // Keyboard navigation
  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      switch (e.key) {
        case "ArrowDown":
          e.preventDefault();
          setActiveIndex((i) => Math.min(i + 1, allItems.length - 1));
          break;
        case "ArrowUp":
          e.preventDefault();
          setActiveIndex((i) => Math.max(i - 1, 0));
          break;
        case "Enter":
          e.preventDefault();
          if (allItems[activeIndex]) {
            executeItem(allItems[activeIndex]);
          }
          break;
        case "Escape":
          e.preventDefault();
          onClose();
          break;
      }
    },
    [allItems, activeIndex, onClose]
  );

  // Scroll active item into view
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const activeEl = list.children[activeIndex] as HTMLElement | undefined;
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [activeIndex]);

  function executeItem(item: CommandItem) {
    switch (item.type) {
      case "nav-patient":
        onNavigateToPatient(item.patientId!);
        break;
      case "nav-tab":
        if (item.id === "nav-dashboard") window.dispatchEvent(new CustomEvent("cmd-nav", { detail: "dashboard" }));
        if (item.id === "nav-agenda") window.dispatchEvent(new CustomEvent("cmd-nav", { detail: "agenda" }));
        break;
      case "create-appointment":
        onCreateAppointment();
        break;
      case "create-note":
        onCreateNote();
        break;
      case "create-invoice":
        onCreateInvoice();
        break;
    }
    onClose();
  }

  if (!isOpen) return null;

  const hasResults = allItems.length > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Paleta de comandos"
      className="fixed inset-0 z-command-palette flex items-start justify-center pt-[15vh] px-4"
      onKeyDown={handleKeyDown}
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Palette panel */}
      <div className="relative w-full max-w-lg bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
        {/* Search input */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-100 dark:border-slate-800">
          <Search className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded={true}
            aria-controls="cmd-list"
            aria-activedescendant={allItems[activeIndex] ? `cmd-item-${allItems[activeIndex].id}` : undefined}
            placeholder='Buscar paciente, acción... (Ctrl+K para abrir)'
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
          />
          <div className="flex items-center gap-1 shrink-0">
            <kbd className="hidden sm:flex items-center gap-0.5 px-1.5 py-0.5 text-[10px] font-mono text-slate-400 bg-slate-100 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
              <span>esc</span>
            </kbd>
          </div>
        </div>

        {/* Results */}
        <ul
          id="cmd-list"
          ref={listRef}
          role="listbox"
          aria-label="Resultados"
          className="max-h-80 overflow-y-auto py-2"
        >
          {!hasResults && (
            <li className="px-4 py-6 text-center text-slate-400 text-xs" role="option" aria-selected="false">
              No se encontraron resultados para "{query}"
            </li>
          )}
          {allItems.map((item, idx) => (
            <li
              key={item.id}
              id={`cmd-item-${item.id}`}
              role="option"
              aria-selected={idx === activeIndex}
              onClick={() => executeItem(item)}
              onMouseEnter={() => setActiveIndex(idx)}
              className={`mx-2 flex items-center gap-3 px-3 py-2 rounded-lg cursor-pointer text-sm transition-colors ${
                idx === activeIndex
                  ? "bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300"
                  : "text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/50"
              }`}
            >
              <span
                className={`shrink-0 ${
                  idx === activeIndex
                    ? "text-teal-600 dark:text-teal-400"
                    : "text-slate-400 dark:text-slate-500"
                }`}
                aria-hidden="true"
              >
                {item.icon}
              </span>
              <span className="flex-1 min-w-0">
                <span className="block font-medium truncate">{item.label}</span>
                {item.sublabel && (
                  <span className="block text-[11px] text-slate-400 dark:text-slate-500 truncate">
                    {item.sublabel}
                  </span>
                )}
              </span>
              {idx === activeIndex && (
                <span className="shrink-0 flex items-center gap-0.5 text-[10px] text-teal-500 font-mono">
                  <CornerDownLeft className="h-3 w-3" />
                  <span>enter</span>
                </span>
              )}
            </li>
          ))}
        </ul>

        {/* Footer */}
        <div className="flex items-center justify-between px-4 py-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">
          <div className="flex items-center gap-3 text-[10px] text-slate-400">
            <span className="flex items-center gap-1">
              <ArrowUp className="h-3 w-3" />
              <ArrowDown className="h-3 w-3" />
              <span>navegar</span>
            </span>
            <span className="flex items-center gap-1">
              <CornerDownLeft className="h-3 w-3" />
              <span>seleccionar</span>
            </span>
          </div>
          <span className="text-[10px] text-slate-400 font-mono">Ctrl+K</span>
        </div>
      </div>
    </div>
  );
}
