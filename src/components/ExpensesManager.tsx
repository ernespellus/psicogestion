/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * ExpensesManager — Gestión de gastos deducibles (PSI-43).
 *
 * Funcionalidades:
 * - CRUD de gastos con categorías precargadas.
 * - Adjunto (foto/PDF del justificante) almacenado en localStorage como base64.
 * - Filtro por categoría y rango de fechas.
 * - Export del libro de gastos a Excel (xlsx-populate, sin contraseña — no lleva
 *   datos clínicos, coherente con ADR-14).
 */

import { useState, useMemo, useRef } from "react";
import {
  Expense, ExpenseCategory, EXPENSE_CATEGORIES,
} from "../types";
import {
  filterByDateRange, buildExpenseBookRows, totalExpenses,
  getYearQuarters,
} from "../utils/expenses";
import { localDB } from "../utils/localDB";

// ---------------------------------------------------------------------------
// Helpers de fecha
// ---------------------------------------------------------------------------

function toLocalInputValue(dateStr: string): string {
  if (!dateStr) return "";
  // YYYY-MM-DD → YYYY-MM-DD (already ISO)
  return dateStr.slice(0, 10);
}

function formatDate(dateStr: string): string {
  if (!dateStr) return "—";
  const [y, m, d] = dateStr.split("-");
  return `${d}/${m}/${y}`;
}

function formatCurrency(n: number): string {
  return `${n.toFixed(2)} €`;
}

// ---------------------------------------------------------------------------
// Adjunto (foto/justificante)
// ---------------------------------------------------------------------------

interface AttachmentState {
  path: string; // base64
  name: string;
}

/** Lee un archivo y lo convierte a base64 para guardar en localStorage. */
function readFileBase64(file: File): Promise<{ path: string; name: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve({ path: reader.result as string, name: file.name });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

// ---------------------------------------------------------------------------
// ExpenseForm (modal de alta / edición)
// ---------------------------------------------------------------------------

interface ExpenseFormProps {
  expense?: Expense;
  onSave: (exp: Expense) => void;
  onDelete?: (id: string) => void;
  onClose: () => void;
}

function ExpenseForm({ expense, onSave, onDelete, onClose }: ExpenseFormProps) {
  const today = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(expense?.date ?? today);
  const [concept, setConcept] = useState(expense?.concept ?? "");
  const [category, setCategory] = useState<ExpenseCategory>(expense?.category ?? "other");
  const [amount, setAmount] = useState(expense?.amount?.toString() ?? "");
  const [notes, setNotes] = useState(expense?.notes ?? "");
  const [attachment, setAttachment] = useState<AttachmentState | null>(
    expense?.attachmentPath
      ? { path: expense.attachmentPath, name: expense.attachmentName ?? "justificante" }
      : null,
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isEdit = !!expense;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    // Limitar a ~5 MB para no explotar localStorage
    if (file.size > 5 * 1024 * 1024) {
      setError("El archivo es demasiado grande (máx. 5 MB).");
      return;
    }
    try {
      const a = await readFileBase64(file);
      setAttachment(a);
      setError("");
    } catch {
      setError("No se pudo leer el archivo.");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!concept.trim()) { setError("El concepto es obligatorio."); return; }
    const amountNum = parseFloat(amount);
    if (isNaN(amountNum) || amountNum <= 0) { setError("Importe inválido."); return; }

    setSaving(true);
    const now = new Date().toISOString();
    const exp: Expense = {
      id: expense?.id ?? crypto.randomUUID(),
      date,
      concept: concept.trim(),
      category,
      amount: Math.round(amountNum * 100) / 100,
      attachmentPath: attachment?.path,
      attachmentName: attachment?.name,
      notes: notes.trim() || undefined,
      createdAt: expense?.createdAt ?? now,
      updatedAt: now,
    };
    onSave(exp);
  };

  const cat = EXPENSE_CATEGORIES.find(c => c.value === category);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="expense-modal-title"
        className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-2xl dark:border-gray-700 dark:bg-gray-900"
      >
        <h2 id="expense-modal-title" className="mb-4 text-xl font-bold text-gray-900 dark:text-white">
          {isEdit ? "Editar gasto" : "Nuevo gasto"}
        </h2>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Fecha */}
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Fecha
            </label>
            <input
              type="date"
              value={toLocalInputValue(date)}
              onChange={e => setDate(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm
                focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500
                dark:border-gray-600 dark:bg-gray-800 dark:text-white"
              required
            />
          </div>

          {/* Concepto */}
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Concepto
            </label>
            <input
              type="text"
              value={concept}
              onChange={e => setConcept(e.target.value)}
              placeholder="Ej: Cuota de colegiación mes de enero"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm
                focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500
                dark:border-gray-600 dark:bg-gray-800 dark:text-white"
              required
              maxLength={200}
            />
          </div>

          {/* Categoría */}
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Categoría
            </label>
            <select
              value={category}
              onChange={e => setCategory(e.target.value as ExpenseCategory)}
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm
                focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500
                dark:border-gray-600 dark:bg-gray-800 dark:text-white"
            >
              {EXPENSE_CATEGORIES.map(cat => (
                <option key={cat.value} value={cat.value}>
                  {cat.label}
                </option>
              ))}
            </select>
            {cat?.deductableNote && (
              <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                💡 {cat.deductableNote}
              </p>
            )}
          </div>

          {/* Importe */}
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Importe (€)
            </label>
            <div className="relative">
              <input
                type="number"
                value={amount}
                onChange={e => setAmount(e.target.value)}
                placeholder="0.00"
                step="0.01"
                min="0.01"
                className="w-full rounded-lg border border-gray-300 py-2 pl-10 pr-3 text-sm
                  focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500
                  dark:border-gray-600 dark:bg-gray-800 dark:text-white"
                required
              />
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400">
                €
              </span>
            </div>
          </div>

          {/* Notas */}
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Notas <span className="text-gray-400">(opcional)</span>
            </label>
            <textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              rows={2}
              placeholder="Detalles adicionales…"
              className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm
                focus:border-teal-500 focus:outline-none focus:ring-1 focus:ring-teal-500
                dark:border-gray-600 dark:bg-gray-800 dark:text-white"
              maxLength={500}
            />
          </div>

          {/* Adjunto */}
          <div>
            <label className="mb-1 block text-sm font-medium text-gray-700 dark:text-gray-300">
              Justificante <span className="text-gray-400">(opcional, máx. 5 MB)</span>
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,.pdf"
              onChange={handleFileChange}
              className="hidden"
            />
            {attachment ? (
              <div className="flex items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 dark:border-gray-700 dark:bg-gray-800">
                <span className="truncate text-sm text-gray-600 dark:text-gray-300">
                  📎 {attachment.name}
                </span>
                <button
                  type="button"
                  onClick={() => setAttachment(null)}
                  className="ml-auto shrink-0 text-sm text-red-500 hover:text-red-700"
                >
                  Eliminar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full rounded-lg border-2 border-dashed border-gray-300 py-2 text-sm
                  text-gray-500 transition hover:border-teal-400 hover:text-teal-600
                  dark:border-gray-600 dark:text-gray-400"
              >
                + Adjuntar foto o PDF del justificante
              </button>
            )}
          </div>

          {error && (
            <p className="text-sm text-red-500" role="alert">{error}</p>
          )}

          {/* Acciones */}
          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="flex-1 rounded-lg bg-teal-600 px-4 py-2 font-medium text-white
                transition hover:bg-teal-700 disabled:opacity-50"
            >
              {saving ? "Guardando…" : isEdit ? "Guardar cambios" : "Añadir gasto"}
            </button>
            {isEdit && onDelete && (
              <button
                type="button"
                onClick={() => {
                  if (confirm("¿Eliminar este gasto?")) onDelete(expense!.id);
                }}
                className="rounded-lg border border-red-200 px-4 py-2 text-sm text-red-500
                  transition hover:bg-red-50 dark:border-red-800 dark:hover:bg-red-900/20"
              >
                Eliminar
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-gray-300 px-4 py-2 text-sm
                text-gray-600 transition hover:bg-gray-100
                dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
            >
              Cancelar
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// ExpensesManager (componente principal)
// ---------------------------------------------------------------------------

export default function ExpensesManager() {
  const [expenses, setExpenses] = useState<Expense[]>(() => localDB.getExpenses());
  const [filterCategory, setFilterCategory] = useState<ExpenseCategory | "all">("all");
  const [filterYear, setFilterYear] = useState<string>(String(new Date().getFullYear()));
  const [filterQuarter, setFilterQuarter] = useState<"all" | "1" | "2" | "3" | "4">("all");
  const [showForm, setShowForm] = useState(false);
  const [editExpense, setEditExpense] = useState<Expense | undefined>();

  const quarters = useMemo(() => getYearQuarters(parseInt(filterYear)), [filterYear]);

  const filtered = useMemo(() => {
    let list = [...expenses];

    // Filter by year
    list = list.filter(e => e.date.startsWith(filterYear));

    // Filter by quarter
    if (filterQuarter !== "all") {
      const q = parseInt(filterQuarter);
      const quarter = quarters.find(qr => qr.quarter === q);
      if (quarter) {
        list = filterByDateRange(list, quarter.startDate, quarter.endDate);
      }
    }

    // Filter by category
    if (filterCategory !== "all") {
      list = list.filter(e => e.category === filterCategory);
    }

    return list.sort((a, b) => b.date.localeCompare(a.date)); // newest first
  }, [expenses, filterCategory, filterYear, filterQuarter, quarters]);

  const totalFiltered = useMemo(
    () => totalExpenses(expenses.filter(e => e.date.startsWith(filterYear)), "1900-01-01", "2099-12-31"),
    // Actually use the filtered list
    [filtered],
  );

  const handleSave = (exp: Expense) => {
    localDB.saveExpense(exp);
    setExpenses(localDB.getExpenses());
    setShowForm(false);
    setEditExpense(undefined);
  };

  const handleDelete = (id: string) => {
    localDB.deleteExpense(id);
    setExpenses(localDB.getExpenses());
    setEditExpense(undefined);
  };

  const handleExportExcel = async () => {
    const year = parseInt(filterYear);
    const yearExpenses = expenses.filter(e => e.date.startsWith(filterYear));
    const rows = buildExpenseBookRows(yearExpenses);

    if (rows.length === 0) {
      alert("No hay gastos para exportar en este período.");
      return;
    }

    // Dynamic import de xlsx-populate (lógica copiada de protectedExport.ts)
    const XlsxPopulate = (await import("xlsx-populate")).default;

    const wb = XlsxPopulate.bookNew();
    const ws = wb.sheet("Gastos");

    // Encabezados
    const headers = ["Fecha", "Concepto", "Categoría", "Importe (€)", "Año", "Trimestre"];
    ws.cell(1, 1).value(headers);
    ws.range(1, 1, 1, headers.length).style({ bold: true, fill: "e0f2f1", border: true });

    // Datos
    rows.forEach((row, i) => {
      const r = i + 2;
      ws.cell(r, 1).value(row.fecha);
      ws.cell(r, 2).value(row.concepto);
      ws.cell(r, 3).value(row.categoria);
      ws.cell(r, 4).value(row.importe);
      ws.cell(r, 5).value(row.anno);
      ws.cell(r, 6).value(`T${row.trimestre}`);
    });

    // Totales
    const lastRow = rows.length + 2;
    ws.cell(lastRow, 1).value("TOTAL");
    ws.cell(lastRow, 4).value(rows.reduce((s, r) => s + r.importe, 0));
    ws.range(lastRow, 1, lastRow, 4).style({ bold: true, fill: "f0f9f9" });

    ws.column(1).width(14);
    ws.column(2).width(40);
    ws.column(3).width(28);
    ws.column(4).width(14);
    ws.column(5).width(8);
    ws.column(6).width(12);

    const buf = await wb.outputAsync();
    const blob = new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `gastos-${filterYear}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const groupedByMonth = useMemo(() => {
    const map = new Map<string, Expense[]>();
    for (const exp of filtered) {
      const month = exp.date.slice(0, 7); // YYYY-MM
      if (!map.has(month)) map.set(month, []);
      map.get(month)!.push(exp);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [filtered]);

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 px-6 py-4 dark:border-gray-700">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
            Gastos deducibles
          </h1>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Registra y categoriza los gastos de tu actividad profesional.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => { setEditExpense(undefined); setShowForm(true); }}
            className="flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-sm
              font-medium text-white transition hover:bg-teal-700"
          >
            <span>+</span> Nuevo gasto
          </button>
          <button
            onClick={handleExportExcel}
            className="flex items-center gap-1.5 rounded-lg border border-gray-300 px-4 py-2
              text-sm font-medium text-gray-700 transition hover:bg-gray-100
              dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
          >
            📥 Exportar libro (Excel)
          </button>
        </div>
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-3 border-b border-gray-100 px-6 py-3
        dark:border-gray-800">
        {/* Año */}
        <div className="flex items-center gap-1.5">
          <label className="text-sm font-medium text-gray-600 dark:text-gray-400">Año</label>
          <select
            value={filterYear}
            onChange={e => setFilterYear(e.target.value)}
            className="rounded-lg border border-gray-300 px-2 py-1 text-sm
              focus:border-teal-500 focus:outline-none dark:border-gray-600 dark:bg-gray-800"
          >
            {[0, 1, 2].map(offset => {
              const y = new Date().getFullYear() - offset;
              return <option key={y} value={y}>{y}</option>;
            })}
          </select>
        </div>

        {/* Trimestre */}
        <div className="flex items-center gap-1.5">
          <label className="text-sm font-medium text-gray-600 dark:text-gray-400">Trimestre</label>
          <select
            value={filterQuarter}
            onChange={e => setFilterQuarter(e.target.value as typeof filterQuarter)}
            className="rounded-lg border border-gray-300 px-2 py-1 text-sm
              focus:border-teal-500 focus:outline-none dark:border-gray-600 dark:bg-gray-800"
          >
            <option value="all">Todos</option>
            <option value="1">T1 (Ene–Mar)</option>
            <option value="2">T2 (Abr–Jun)</option>
            <option value="3">T3 (Jul–Sep)</option>
            <option value="4">T4 (Oct–Dic)</option>
          </select>
        </div>

        {/* Categoría */}
        <div className="flex items-center gap-1.5">
          <label className="text-sm font-medium text-gray-600 dark:text-gray-400">Categoría</label>
          <select
            value={filterCategory}
            onChange={e => setFilterCategory(e.target.value as ExpenseCategory | "all")}
            className="rounded-lg border border-gray-300 px-2 py-1 text-sm
              focus:border-teal-500 focus:outline-none dark:border-gray-600 dark:bg-gray-800"
          >
            <option value="all">Todas</option>
            {EXPENSE_CATEGORIES.map(c => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
        </div>

        {/* Total del filtro */}
        <div className="ml-auto rounded-lg bg-teal-50 px-3 py-1.5 text-sm font-bold
          text-teal-700 dark:bg-teal-900/30 dark:text-teal-300">
          Total: {formatCurrency(filtered.reduce((s, e) => s + e.amount, 0))}
          <span className="ml-2 font-normal text-teal-600 dark:text-teal-400">
            ({filtered.length} gasto{filtered.length !== 1 ? "s" : ""})
          </span>
        </div>
      </div>

      {/* Lista */}
      <div className="flex-1 overflow-auto px-6 py-4">
        {groupedByMonth.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <div className="mb-4 text-5xl">📭</div>
            <h3 className="mb-2 text-lg font-medium text-gray-700 dark:text-gray-300">
              Sin gastos registrados
            </h3>
            <p className="mb-4 text-sm text-gray-500 dark:text-gray-400">
              {filterCategory !== "all" || filterQuarter !== "all"
                ? "Prueba a cambiar los filtros."
                : "Empieza añadiendo tu primer gasto deducible."}
            </p>
            <button
              onClick={() => { setEditExpense(undefined); setShowForm(true); }}
              className="rounded-lg bg-teal-600 px-4 py-2 text-sm font-medium text-white
                transition hover:bg-teal-700"
            >
              + Añadir el primer gasto
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            {groupedByMonth.map(([month, monthExpenses]) => (
              <div key={month}>
                <h3 className="mb-2 text-sm font-bold uppercase tracking-wider text-gray-400
                  dark:text-gray-500">
                  {new Date(month + "-01").toLocaleDateString("es-ES", { month: "long", year: "numeric" })}
                </h3>
                <div className="space-y-2">
                  {monthExpenses.map(exp => {
                    const cat = EXPENSE_CATEGORIES.find(c => c.value === exp.category);
                    return (
                      <div
                        key={exp.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => { setEditExpense(exp); setShowForm(true); }}
                        onKeyDown={e => e.key === "Enter" && setEditExpense(exp)}
                        className="flex cursor-pointer items-center gap-3 rounded-xl border
                          border-gray-100 bg-white px-4 py-3 shadow-sm transition
                          hover:border-teal-200 hover:shadow-md
                          dark:border-gray-700 dark:bg-gray-800"
                      >
                        {/* Icono categoría */}
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center
                          rounded-full bg-teal-50 text-lg dark:bg-teal-900/40">
                          {exp.category === "collegiate_fee" ? "🏛️" :
                           exp.category === "rc_insurance" ? "🛡️" :
                           exp.category === "consultancy_rent" ? "🏠" :
                           exp.category === "autonomous_fee" ? "💼" :
                           exp.category === "training_supervision" ? "📚" :
                           exp.category === "software" ? "💻" :
                           exp.category === "material" ? "📦" :
                           exp.category === "travel" ? "🚗" : "📋"}
                        </div>

                        {/* Info */}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-gray-800 dark:text-white">
                            {exp.concept}
                          </p>
                          <p className="text-xs text-gray-400 dark:text-gray-500">
                            {cat?.label ?? exp.category}
                          </p>
                        </div>

                        {/* Fecha */}
                        <span className="shrink-0 text-xs text-gray-400 dark:text-gray-500">
                          {formatDate(exp.date)}
                        </span>

                        {/* Importe */}
                        <span className="shrink-0 font-mono text-sm font-bold text-gray-700
                          dark:text-gray-200">
                          {formatCurrency(exp.amount)}
                        </span>

                        {/* Adjunto */}
                        {exp.attachmentPath && (
                          <span title="Tiene justificante" className="shrink-0 text-sm">📎</span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Modal de formulario */}
      {showForm && (
        <ExpenseForm
          expense={editExpense}
          onSave={handleSave}
          onDelete={editExpense ? handleDelete : undefined}
          onClose={() => { setShowForm(false); setEditExpense(undefined); }}
        />
      )}
    </div>
  );
}
