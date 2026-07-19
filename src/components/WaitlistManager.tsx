/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * WaitlistManager — Panel de lista de espera con auto-relleno de huecos (PSI-49).
 *
 * Muestra los pacientes en espera, permite añadir/quitar entradas,
 * y muestra el estado de las ofertas enviadas.
 */

import { useState, useMemo, useCallback } from "react";
import { Clock, Plus, Trash2, CheckCircle2, XCircle, Users } from "lucide-react";
import { localDB } from "../utils/localDB";
import type { WaitlistEntry } from "../types";

const DAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];

function statusLabel(s: WaitlistEntry["status"]) {
  return {
    waiting: "En espera",
    offered: "Oferta enviada",
    accepted: "Cita asignada",
    expired: "Oferta expirada",
    removed: "Retirada",
  }[s];
}

function statusColor(s: WaitlistEntry["status"]) {
  return {
    waiting: "bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300",
    offered: "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300",
    accepted: "bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-300",
    expired: "bg-gray-100 text-gray-500 dark:bg-gray-800 dark:text-gray-400",
    removed: "bg-red-50 text-red-400 dark:bg-red-950/20 dark:text-red-300",
  }[s];
}

export default function WaitlistManager() {
  const [entries, setEntries] = useState<WaitlistEntry[]>(() => localDB.getWaitlist());
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    patientId: "",
    patientName: "",
    preferredDays: [1, 2, 3, 4, 5] as number[],
    priority: 2 as 1 | 2 | 3,
    notes: "",
  });
  const [error, setError] = useState("");

  const refresh = useCallback(() => setEntries(localDB.getWaitlist()), []);

  const handleAdd = useCallback(() => {
    if (!form.patientId || !form.patientName) {
      setError("Selecciona un paciente.");
      return;
    }
    const entry: WaitlistEntry = {
      id: crypto.randomUUID(),
      patientId: form.patientId,
      patientName: form.patientName,
      preferredDays: form.preferredDays,
      preferredHours: [],
      priority: form.priority,
      status: "waiting",
      createdAt: new Date().toISOString(),
      notes: form.notes || undefined,
    };
    localDB.saveWaitlistEntry(entry);
    localDB.addAuditLog({
      action: "waitlist_added",
      details: `Paciente ${form.patientName} añadido a la lista de espera (prioridad ${form.priority}).`,
      patientId: form.patientId,
      patientName: form.patientName,
    });
    setForm({ patientId: "", patientName: "", preferredDays: [1, 2, 3, 4, 5], priority: 2, notes: "" });
    setShowForm(false);
    setError("");
    refresh();
  }, [form, refresh]);

  const handleRemove = useCallback((id: string) => {
    if (!confirm("¿Retirar a este paciente de la lista de espera?")) return;
    localDB.deleteWaitlistEntry(id);
    refresh();
  }, [refresh]);

  const handleSetExpired = useCallback((id: string) => {
    const e = entries.find(x => x.id === id);
    if (!e) return;
    localDB.saveWaitlistEntry({ ...e, status: "expired" });
    refresh();
  }, [entries, refresh]);

  const patients = useMemo(() => localDB.getPatients(), []);

  const toggleDay = (day: number) => {
    setForm(f => ({
      ...f,
      preferredDays: f.preferredDays.includes(day)
        ? f.preferredDays.filter(d => d !== day)
        : [...f.preferredDays, day].sort(),
    }));
  };

  return (
    <div className="flex flex-col h-full">
      {/* Header */}
      <div className="border-b border-gray-200 px-4 py-3 flex items-center justify-between
        dark:border-gray-700 bg-white dark:bg-gray-900">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-gray-500" />
          <span className="text-sm font-semibold text-gray-700 dark:text-gray-200">
            Lista de espera
          </span>
          <span className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-bold text-blue-700
            dark:bg-blue-950/40 dark:text-blue-300">
            {entries.filter(e => e.status === "waiting").length}
          </span>
        </div>
        <button
          onClick={() => setShowForm(v => !v)}
          className="flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs
            font-medium text-white transition hover:bg-teal-700"
        >
          <Plus size={14} />
          Añadir
        </button>
      </div>

      {/* Add form */}
      {showForm && (
        <div className="border-b border-gray-200 bg-amber-50 px-4 py-3 space-y-3 dark:border-gray-700 dark:bg-amber-950/20">
          <p className="text-xs font-bold text-amber-700 dark:text-amber-300">
            Añadir a la lista de espera
          </p>

          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
              Paciente
            </label>
            <select
              value={form.patientId}
              onChange={e => {
                const p = patients.find(p => p.id === e.target.value);
                setForm(f => ({ ...f, patientId: e.target.value, patientName: p?.name ?? "" }));
              }}
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm
                focus:border-teal-500 focus:outline-none dark:border-gray-600 dark:bg-gray-800"
            >
              <option value="">Seleccionar paciente…</option>
              {patients.map(p => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>

          {/* Preferred days */}
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
              Días preferidos
            </label>
            <div className="flex gap-1">
              {DAYS.map((day, i) => (
                <button
                  key={i}
                  onClick={() => toggleDay(i)}
                  className={`h-8 w-8 rounded-full text-xs font-medium transition ${
                    form.preferredDays.includes(i)
                      ? "bg-teal-600 text-white"
                      : "bg-gray-200 text-gray-600 dark:bg-gray-700 dark:text-gray-300"
                  }`}
                >
                  {day[0]}
                </button>
              ))}
            </div>
          </div>

          {/* Priority */}
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
              Prioridad
            </label>
            <div className="flex gap-2">
              {([{ v: 1, l: "Alta" }, { v: 2, l: "Media" }, { v: 3, l: "Baja" }] as const).map(p => (
                <button
                  key={p.v}
                  onClick={() => setForm(f => ({ ...f, priority: p.v }))}
                  className={`flex-1 rounded-lg border py-1.5 text-xs font-medium transition ${
                    form.priority === p.v
                      ? "border-teal-600 bg-teal-50 text-teal-700 dark:bg-teal-950/40 dark:text-teal-300"
                      : "border-gray-300 text-gray-600 dark:border-gray-600 dark:text-gray-400"
                  }`}
                >
                  {p.l}
                </button>
              ))}
            </div>
          </div>

          {/* Notes */}
          <div>
            <label className="mb-1 block text-xs font-medium text-gray-600 dark:text-gray-400">
              Notas (opcional)
            </label>
            <input
              value={form.notes}
              onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
              placeholder="Preferencias, notas internas…"
              className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm
                focus:border-teal-500 focus:outline-none dark:border-gray-600 dark:bg-gray-800"
            />
          </div>

          {error && <p className="text-xs text-red-600">{error}</p>}

          <div className="flex gap-2">
            <button
              onClick={handleAdd}
              className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-teal-700"
            >
              Añadir a la lista
            </button>
            <button
              onClick={() => { setShowForm(false); setError(""); }}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-600 transition
                hover:bg-gray-100 dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
            >
              Cancelar
            </button>
          </div>
        </div>
      )}

      {/* List */}
      <div className="flex-1 overflow-auto">
        {entries.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Clock className="mb-3 h-10 w-10 text-gray-300 dark:text-gray-600" />
            <p className="text-sm text-gray-500 dark:text-gray-400">
              No hay pacientes en espera
            </p>
            <p className="mt-1 text-xs text-gray-400">
              Cancela una cita con hueco para activar el auto-relleno
            </p>
          </div>
        ) : (
          <div className="divide-y divide-gray-100 dark:divide-gray-800">
            {entries
              .filter(e => e.status !== "removed")
              .sort((a, b) => a.priority - b.priority || a.createdAt.localeCompare(b.createdAt))
              .map(entry => (
                <div key={entry.id} className="flex items-start gap-3 px-4 py-3">
                  {/* Priority badge */}
                  <div className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold
                    ${entry.priority === 1 ? "bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300" :
                      entry.priority === 2 ? "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300" :
                      "bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-300"}`}>
                    {entry.priority === 1 ? "!" : entry.priority}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium text-gray-800 dark:text-gray-200">
                        {entry.patientName}
                      </span>
                      <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusColor(entry.status)}`}>
                        {statusLabel(entry.status)}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-xs text-gray-400">
                      <span>Días: </span>
                      {DAYS.map((d, i) => (
                        <span key={i} className={entry.preferredDays.includes(i) ? "text-teal-600" : "text-gray-300"}>
                          {d}
                        </span>
                      ))}
                      {entry.notes && <span className="italic ml-2">{entry.notes}</span>}
                    </div>
                    {entry.status === "offered" && (
                      <p className="mt-1 text-xs text-amber-600 dark:text-amber-400">
                        ⏳ Oferta pendiente — se creará automáticamente al aceptar
                      </p>
                    )}
                  </div>

                  {/* Actions */}
                  {(entry.status === "waiting" || entry.status === "expired") && (
                    <button
                      onClick={() => handleRemove(entry.id)}
                      title="Retirar de la lista"
                      className="shrink-0 rounded-lg p-1.5 text-gray-400 transition hover:bg-red-50 hover:text-red-500
                        dark:hover:bg-red-950/30"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                  {entry.status === "offered" && (
                    <button
                      onClick={() => handleSetExpired(entry.id)}
                      title="Marcar oferta como expirada"
                      className="shrink-0 rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 dark:hover:bg-gray-800"
                    >
                      <XCircle size={14} />
                    </button>
                  )}
                </div>
              ))
            }
          </div>
        )}
      </div>
    </div>
  );
}
