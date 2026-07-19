/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * ImportPatientsManager — Importador de pacientes desde CSV/Excel (PSI-54).
 *
 * Flujo:
 * 1. Subir fichero (drag & drop o click).
 * 2. Autodetección de columnas (cabecera).
 * 3. Mapeo manual de columnas (el usuario confirma/ajusta).
 * 4. Vista previa con validación (filas buenas vs. erroneous).
 * 5. Selección de filas a importar.
 * 6. Confirmar → import a localDB.
 */

import { useState, useCallback, useRef } from "react";
import {
  parseCSV,
  parseExcelColumns,
  parseExcelRows,
  autoDetectMapping,
  parseRows,
  importPatients,
  type ColumnMapping,
  type ColumnKey,
  type ParsedRow,
} from "../utils/patientImport";

type Step = "upload" | "mapping" | "preview" | "done";

const COLUMN_OPTIONS: { value: ColumnKey; label: string }[] = [
  { value: "ignore", label: "— Ignorar —" },
  { value: "name", label: "Nombre" },
  { value: "surname", label: "Apellidos" },
  { value: "email", label: "Email" },
  { value: "phone", label: "Teléfono" },
  { value: "dni", label: "DNI / NIE" },
  { value: "dateOfBirth", label: "Fecha nacimiento" },
  { value: "address", label: "Dirección" },
  { value: "notes", label: "Notas" },
];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function ImportPatientsManager() {
  const [step, setStep] = useState<Step>("upload");
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<ColumnMapping[]>([]);
  const [parsedRows, setParsedRows] = useState<ParsedRow[]>([]);
  const [result, setResult] = useState<{ imported: number; skipped: number } | null>(null);
  const [error, setError] = useState("");
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);

  // -------------------------------------------------------------------------
  // Lectura del fichero
  // -------------------------------------------------------------------------

  const processFile = useCallback(async (file: File) => {
    setError("");
    try {
      let rawHeaders: string[];
      let rawRows: string[][];

      if (file.name.endsWith(".csv") || file.name.endsWith(".tsv")) {
        const text = await file.text();
        const parsed = parseCSV(text);
        rawHeaders = parsed[0] ?? [];
        rawRows = parsed.slice(1);
      } else if (file.name.endsWith(".xlsx") || file.name.endsWith(".xls")) {
        const buffer = await file.arrayBuffer();
        rawHeaders = await parseExcelColumns(buffer);
        rawRows = (await parseExcelRows(buffer)).slice(1); // skip header row
      } else {
        setError("Formato no soportado. Usa CSV o Excel (.xlsx / .xls).");
        return;
      }

      if (rawHeaders.length === 0) {
        setError("El fichero está vacío o no tiene cabecera.");
        return;
      }

      const detectedMapping = autoDetectMapping(rawHeaders);
      setHeaders(rawHeaders);
      setRows(rawRows);
      setMapping(detectedMapping);
      setStep("mapping");
    } catch (err: any) {
      setError(`Error al leer el fichero: ${err.message}`);
    }
  }, []);

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (file) processFile(file);
    },
    [processFile],
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const file = e.dataTransfer.files[0];
      if (file) processFile(file);
    },
    [processFile],
  );

  // -------------------------------------------------------------------------
  // Mapping
  // -------------------------------------------------------------------------

  const handleMappingChange = (idx: number, targetKey: ColumnKey) => {
    const updated = [...mapping];
    updated[idx] = { ...updated[idx], targetKey };
    setMapping(updated);
  };

  const handleProceedToPreview = useCallback(() => {
    setError("");
    try {
      const parsed = parseRows(headers, rows, mapping);
      setParsedRows(parsed);
      setStep("preview");
    } catch (err: any) {
      setError(`Error al procesar: ${err.message}`);
    }
  }, [headers, rows, mapping]);

  // -------------------------------------------------------------------------
  // Preview — toggle row selection
  // -------------------------------------------------------------------------

  const toggleRow = (idx: number) => {
    const updated = [...parsedRows];
    updated[idx] = { ...updated[idx], selected: !updated[idx].selected };
    setParsedRows(updated);
  };

  const toggleAll = (selected: boolean) => {
    setParsedRows(prev => prev.map(r => ({ ...r, selected })));
  };

  // -------------------------------------------------------------------------
  // Importar
  // -------------------------------------------------------------------------

  const handleImport = useCallback(async () => {
    setImporting(true);
    setError("");
    try {
      const res = importPatients(parsedRows.filter(r => r.selected));
      setResult({ imported: res.imported, skipped: parsedRows.length - res.imported });
      setStep("done");
    } catch (err: any) {
      setError(`Error al importar: ${err.message}`);
    } finally {
      setImporting(false);
    }
  }, [parsedRows]);

  // -------------------------------------------------------------------------
  // Reset
  // -------------------------------------------------------------------------

  const handleReset = () => {
    setStep("upload");
    setHeaders([]);
    setRows([]);
    setMapping([]);
    setParsedRows([]);
    setResult(null);
    setError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  // -------------------------------------------------------------------------
  // Render
  // -------------------------------------------------------------------------

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="border-b border-gray-200 px-6 py-4 dark:border-gray-700">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">
          Importar pacientes
        </h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Importa pacientes desde un fichero CSV o Excel. Ningún dato sale de tu navegador.
        </p>
      </div>

      <div className="flex-1 overflow-auto p-6">
        {/* Step indicator */}
        <div className="mb-6 flex items-center gap-2 text-sm">
          {(["upload", "mapping", "preview", "done"] as Step[]).map((s, i) => (
            <div key={s} className="flex items-center gap-1">
              <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                i === ["upload", "mapping", "preview", "done"].indexOf(step)
                  ? "bg-teal-600 text-white"
                  : "bg-gray-200 text-gray-500 dark:bg-gray-700 dark:text-gray-400"
              }`}>
                {i + 1}
              </span>
              <span className={`hidden sm:inline ${
                i === ["upload", "mapping", "preview", "done"].indexOf(step)
                  ? "font-medium text-gray-800 dark:text-white"
                  : "text-gray-400"
              }`}>
                {s === "upload" ? "Subir fichero" :
                 s === "mapping" ? "Mapear columnas" :
                 s === "preview" ? "Vista previa" : "Resultado"}
              </span>
              {i < 3 && <span className="mx-1 text-gray-300">›</span>}
            </div>
          ))}
        </div>

        {/* Error */}
        {error && (
          <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700
            dark:border-red-800 dark:bg-red-900/20 dark:text-red-300">
            {error}
          </div>
        )}

        {/* Step: Upload */}
        {step === "upload" && (
          <div
            role="button"
            tabIndex={0}
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={e => e.key === "Enter" && fileInputRef.current?.click()}
            onDragOver={e => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
            className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed py-16 transition-colors cursor-pointer ${
              dragOver
                ? "border-teal-400 bg-teal-50 dark:bg-teal-900/20"
                : "border-gray-300 bg-gray-50 hover:border-teal-300 hover:bg-teal-50/50 dark:border-gray-700 dark:bg-gray-900 dark:hover:border-teal-600"
            }`}
          >
            <div className="mb-4 text-5xl">📄</div>
            <p className="mb-1 text-lg font-medium text-gray-700 dark:text-white">
              Arrastra tu fichero aquí
            </p>
            <p className="mb-4 text-sm text-gray-500 dark:text-gray-400">
              o haz clic para buscar — CSV, XLSX, XLS
            </p>
            <span className="rounded-lg bg-gray-200 px-4 py-2 text-sm text-gray-600 dark:bg-gray-800 dark:text-gray-300">
              Seleccionar fichero
            </span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.tsv,.xlsx,.xls"
              onChange={handleFileChange}
              className="hidden"
            />
          </div>
        )}

        {/* Step: Mapping */}
        {step === "mapping" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-700 dark:text-gray-200">
                  {headers.length} columnas detectadas · {rows.length} filas de datos
                </p>
                <p className="text-xs text-gray-500">
                  Ajusta el mapeo de cada columna. La primera fila se usa como cabecera.
                </p>
              </div>
              <button
                onClick={handleReset}
                className="text-sm text-gray-500 hover:text-red-500"
              >
                Cancelar
              </button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-gray-200 dark:border-gray-700">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-gray-50 dark:bg-gray-800">
                    <th className="px-4 py-2 text-left text-xs font-bold text-gray-500 uppercase">
                      Columna del fichero
                    </th>
                    <th className="px-4 py-2 text-left text-xs font-bold text-gray-500 uppercase">
                      Mapeo asignado
                    </th>
                    <th className="px-4 py-2 text-left text-xs font-bold text-gray-500 uppercase">
                      Vista previa (primera fila)
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {headers.map((header, idx) => {
                    const sample = rows[0]?.[idx] ?? "";
                    return (
                      <tr key={idx} className="border-t border-gray-100 dark:border-gray-800">
                        <td className="px-4 py-2">
                          <code className="text-xs font-medium text-gray-700 dark:text-gray-300">
                            {header}
                          </code>
                        </td>
                        <td className="px-4 py-2">
                          <select
                            value={mapping[idx]?.targetKey ?? "ignore"}
                            onChange={e => handleMappingChange(idx, e.target.value as ColumnKey)}
                            className="rounded-lg border border-gray-300 bg-white px-2 py-1 text-xs
                              focus:border-teal-500 focus:outline-none dark:border-gray-600 dark:bg-gray-800"
                          >
                            {COLUMN_OPTIONS.map(opt => (
                              <option key={opt.value} value={opt.value}>{opt.label}</option>
                            ))}
                          </select>
                        </td>
                        <td className="px-4 py-2 text-xs text-gray-500 dark:text-gray-400">
                          <span className="truncate max-w-48 inline-block align-bottom">{sample}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-3">
              <button
                onClick={handleReset}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm
                  text-gray-600 transition hover:bg-gray-100
                  dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
              >
                Cancelar
              </button>
              <button
                onClick={handleProceedToPreview}
                className="rounded-lg bg-teal-600 px-6 py-2 text-sm font-medium text-white
                  transition hover:bg-teal-700"
              >
                Ver vista previa →
              </button>
            </div>
          </div>
        )}

        {/* Step: Preview */}
        {step === "preview" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-700 dark:text-gray-200">
                  {parsedRows.filter(r => r.selected).length} de {parsedRows.length} filas seleccionadas para importar
                </p>
                <p className="text-xs text-gray-500">
                  Las filas con errores se pueden incluir o excluir manualmente.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  onClick={() => toggleAll(true)}
                  className="text-xs text-teal-600 hover:underline"
                >
                  Seleccionar todas
                </button>
                <span className="text-gray-300">·</span>
                <button
                  onClick={() => toggleAll(false)}
                  className="text-xs text-gray-500 hover:underline"
                >
                  Deseleccionar todas
                </button>
              </div>
            </div>

            {/* Summary */}
            <div className="flex gap-4 text-sm">
              <div className="rounded-lg bg-green-50 px-3 py-2 border border-green-200 dark:bg-green-900/20 dark:border-green-800">
                <span className="font-bold text-green-700 dark:text-green-300">
                  {parsedRows.filter(r => r.selected && r.errors.length === 0).length}
                </span>{" "}
                <span className="text-green-600 dark:text-green-400">válidas</span>
              </div>
              <div className="rounded-lg bg-red-50 px-3 py-2 border border-red-200 dark:bg-red-900/20 dark:border-red-800">
                <span className="font-bold text-red-700 dark:text-red-300">
                  {parsedRows.filter(r => r.errors.length > 0).length}
                </span>{" "}
                <span className="text-red-600 dark:text-red-400">con errores</span>
              </div>
              <div className="rounded-lg bg-gray-50 px-3 py-2 border border-gray-200 dark:bg-gray-800 dark:border-gray-700">
                <span className="font-bold text-gray-700 dark:text-gray-300">
                  {parsedRows.filter(r => !r.selected && r.errors.length === 0).length}
                </span>{" "}
                <span className="text-gray-500">no seleccionadas</span>
              </div>
            </div>

            {/* Rows */}
            <div className="max-h-96 overflow-auto rounded-xl border border-gray-200 dark:border-gray-700">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-gray-50 dark:bg-gray-800">
                  <tr>
                    <th className="px-3 py-2 text-left w-8"></th>
                    <th className="px-3 py-2 text-left text-gray-500 uppercase font-bold">Fila</th>
                    <th className="px-3 py-2 text-left text-gray-500 uppercase font-bold">Nombre</th>
                    <th className="px-3 py-2 text-left text-gray-500 uppercase font-bold">Email</th>
                    <th className="px-3 py-2 text-left text-gray-500 uppercase font-bold">DNI</th>
                    <th className="px-3 py-2 text-left text-gray-500 uppercase font-bold">Teléfono</th>
                    <th className="px-3 py-2 text-left text-gray-500 uppercase font-bold">Fecha nac.</th>
                    <th className="px-3 py-2 text-left text-gray-500 uppercase font-bold">Errores</th>
                  </tr>
                </thead>
                <tbody>
                  {parsedRows.map((row, idx) => {
                    const hasErrors = row.errors.length > 0;
                    return (
                      <tr
                        key={idx}
                        className={`border-t border-gray-100 dark:border-gray-800 cursor-pointer transition-colors ${
                          row.selected
                            ? hasErrors ? "bg-amber-50 dark:bg-amber-950/20" : "bg-green-50 dark:bg-green-950/20"
                            : "bg-white dark:bg-gray-900"
                        } ${hasErrors ? "opacity-80" : ""}`}
                        onClick={() => toggleRow(idx)}
                      >
                        <td className="px-3 py-2">
                          <input
                            type="checkbox"
                            checked={row.selected}
                            onChange={() => toggleRow(idx)}
                            className="rounded border-gray-300"
                          />
                        </td>
                        <td className="px-3 py-2 text-gray-400">#{row.rowIndex}</td>
                        <td className="px-3 py-2 text-gray-700 dark:text-gray-200">{row.parsed.name ?? "—"}</td>
                        <td className="px-3 py-2 text-gray-700 dark:text-gray-200">{row.parsed.email ?? "—"}</td>
                        <td className="px-3 py-2 text-gray-700 dark:text-gray-200 font-mono">{row.parsed.dni ?? "—"}</td>
                        <td className="px-3 py-2 text-gray-700 dark:text-gray-200">{row.parsed.phone ?? "—"}</td>
                        <td className="px-3 py-2 text-gray-700 dark:text-gray-200">{row.parsed.dateOfBirth ?? "—"}</td>
                        <td className="px-3 py-2">
                          {row.errors.length > 0 ? (
                            <span className="text-red-500 text-xs" title={row.errors.join("; ")}>
                              ⚠ {row.errors[0]}
                            </span>
                          ) : (
                            <span className="text-green-500">✅</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between">
              <button
                onClick={() => setStep("mapping")}
                className="text-sm text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
              >
                ← Volver al mapeo
              </button>
              <button
                onClick={handleImport}
                disabled={importing || parsedRows.filter(r => r.selected).length === 0}
                className="flex items-center gap-2 rounded-lg bg-teal-600 px-6 py-2 text-sm
                  font-medium text-white transition hover:bg-teal-700 disabled:opacity-50"
              >
                {importing ? "Importando…" : `Importar ${parsedRows.filter(r => r.selected).length} pacientes`}
              </button>
            </div>
          </div>
        )}

        {/* Step: Done */}
        {step === "done" && result && (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <div className="mb-4 text-6xl">🎉</div>
            <h2 className="mb-2 text-2xl font-bold text-gray-800 dark:text-white">
              ¡Importación completada!
            </h2>
            <p className="mb-6 text-gray-500 dark:text-gray-400">
              {result.imported} paciente{result.imported !== 1 ? "s" : ""} importado{result.imported !== 1 ? "s" : ""} con éxito.
              {result.skipped > 0 && ` ${result.skipped} fila${result.skipped !== 1 ? "s" : ""} omitida${result.skipped !== 1 ? "s" : ""}.`}
            </p>
            <div className="flex gap-3">
              <button
                onClick={handleReset}
                className="rounded-lg border border-gray-300 px-6 py-2 text-sm
                  text-gray-700 transition hover:bg-gray-100
                  dark:border-gray-600 dark:text-gray-300 dark:hover:bg-gray-800"
              >
                Importar más
              </button>
              <button
                onClick={() => window.location.href = "/#patients"}
                className="rounded-lg bg-teal-600 px-6 py-2 text-sm font-medium text-white
                  transition hover:bg-teal-700"
              >
                Ver pacientes
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
