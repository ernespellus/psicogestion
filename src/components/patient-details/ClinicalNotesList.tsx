/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo } from "react";
import { FileText, Search, PlusCircle } from "lucide-react";
import { SessionNote } from "../../types";

interface ClinicalNotesListProps {
  notes: SessionNote[];
  decryptedNotes: Record<string, string>;
  decryptedAddenda?: Record<string, string>;
  onAddAddendum?: (noteId: string) => void;
}

// Historial de notas de sesión clínicas (descifradas client-side), con
// búsqueda por texto/etiqueta, filtro por rango de fechas y adendas.
export default function ClinicalNotesList({ notes, decryptedNotes, decryptedAddenda = {}, onAddAddendum }: ClinicalNotesListProps) {
  const [query, setQuery] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return notes.filter(note => {
      if (fromDate && note.date < fromDate) return false;
      if (toDate && note.date > toDate) return false;
      if (!q) return true;
      const content = note.encrypted ? (decryptedNotes[note.id] || "") : note.content;
      const haystack = `${note.title} ${content} ${(note.tags || []).join(" ")}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [notes, decryptedNotes, query, fromDate, toDate]);

  return (
    <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800 shadow-xs space-y-3">
      <div className="flex justify-between items-center pb-1.5 border-b border-slate-100 dark:border-slate-850">
        <div className="flex items-center gap-1.5">
          <FileText className="h-4 w-4 text-teal-600" />
          <h3 className="font-bold text-slate-800 dark:text-white text-xs uppercase tracking-wider font-display">
            Historial de Sesiones Clínicas (E2EE)
          </h3>
        </div>
        <span className="text-[9px] font-mono text-slate-400">
          {filtered.length === notes.length ? `Total: ${notes.length} sesiones` : `${filtered.length} de ${notes.length} sesiones`}
        </span>
      </div>

      {notes.length > 0 && (
        <div className="flex flex-wrap gap-2 items-center">
          <div className="relative flex-1 min-w-[160px]">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-3 w-3 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por texto, título o etiqueta..."
              className="w-full pl-6 pr-2 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-[11px] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500"
            />
          </div>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            title="Desde"
            className="px-2 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-[10px] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
          />
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            title="Hasta"
            className="px-2 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-[10px] bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
          />
          {(query || fromDate || toDate) && (
            <button
              onClick={() => { setQuery(""); setFromDate(""); setToDate(""); }}
              className="text-[10px] font-semibold text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              Limpiar
            </button>
          )}
        </div>
      )}

      {notes.length === 0 ? (
        <div className="py-8 text-center border border-dashed border-slate-100 dark:border-slate-800/80 rounded-lg">
          <p className="text-slate-400 text-xs italic">No hay notas de sesión cargadas para este paciente.</p>
        </div>
      ) : filtered.length === 0 ? (
        <div className="py-8 text-center border border-dashed border-slate-100 dark:border-slate-800/80 rounded-lg">
          <p className="text-slate-400 text-xs italic">Ninguna sesión coincide con la búsqueda.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((note) => {
            const plainTextContent = note.encrypted
              ? decryptedNotes[note.id] || "Descifrando..."
              : note.content;

            return (
              <div
                key={note.id}
                className="bg-slate-50/45 dark:bg-slate-950/20 border border-slate-150 dark:border-slate-850 p-3 rounded-lg space-y-2"
              >
                <div className="flex justify-between items-start">
                  <div className="space-y-0.5">
                    <h4 className="font-bold text-slate-900 dark:text-white text-[11px]">{note.title}</h4>
                    <div className="flex items-center gap-2 text-[9px] text-slate-400 font-mono">
                      <span>Fecha: {new Date(note.date).toLocaleDateString("es-ES")}</span>
                      <span>•</span>
                      <span>Duración: {note.durationMinutes} min</span>
                    </div>
                  </div>

                  <span className="px-1.5 py-0.5 bg-teal-50 dark:bg-teal-950/30 text-teal-700 dark:text-teal-400 border border-teal-100/50 dark:border-teal-900/30 rounded text-[9px] font-bold font-mono">
                    Mejora: {note.evolutionScore}/10
                  </span>
                </div>

                <p className="text-[11px] text-slate-700 dark:text-slate-300 leading-relaxed font-sans whitespace-pre-wrap">
                  {plainTextContent}
                </p>

                {note.tags && note.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1 border-t border-slate-100 dark:border-slate-850/60">
                    {note.tags.map(t => (
                      <span key={t} className="px-1 py-0.2 bg-slate-200/50 dark:bg-slate-850 text-slate-600 dark:text-slate-300 rounded-sm text-[8px] font-bold">
                        {t}
                      </span>
                    ))}
                  </div>
                )}

                {/* Adendas: correcciones/ampliaciones fechadas, la nota original no se edita */}
                {note.addenda && note.addenda.length > 0 && (
                  <div className="pt-1.5 border-t border-slate-100 dark:border-slate-850/60 space-y-1.5">
                    {note.addenda.map(a => (
                      <div key={a.id} className="pl-2 border-l-2 border-indigo-300 dark:border-indigo-800">
                        <span className="text-[8px] font-bold text-indigo-500 uppercase tracking-wider block">
                          Adenda · {new Date(a.date).toLocaleString("es-ES")}
                        </span>
                        <p className="text-[10.5px] text-slate-600 dark:text-slate-300 leading-snug whitespace-pre-wrap">
                          {a.encrypted ? (decryptedAddenda[a.id] || "Descifrando...") : a.content}
                        </p>
                      </div>
                    ))}
                  </div>
                )}

                {onAddAddendum && (
                  <button
                    onClick={() => onAddAddendum(note.id)}
                    className="flex items-center gap-1 text-[9px] font-bold text-teal-600 dark:text-teal-400 hover:underline cursor-pointer pt-0.5"
                  >
                    <PlusCircle className="h-2.5 w-2.5" /> Añadir adenda
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
