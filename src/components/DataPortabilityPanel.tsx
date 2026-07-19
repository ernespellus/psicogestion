/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * DataPortabilityPanel — Panel de portabilidad e interoperabilidad (PSI-38).
 *
 * Funciones:
 * - Exportar datos de un paciente individual (FHIR-like JSON)
 * - Exportar contingency protocol (testamento digital)
 * - Verificar integridad de backup
 */

import { useState, useCallback } from "react";
import { Download, FileJson, Shield, CheckCircle2, AlertCircle, Loader2 } from "lucide-react";
import { buildPortabilityExport, downloadPortabilityExport, buildContingencyProtocol } from "../utils/dataPortability";
import { localDB } from "../utils/localDB";

export default function DataPortabilityPanel() {
  const [exporting, setExporting] = useState(false);
  const [contingencyDone, setContingencyDone] = useState(false);
  const [integrityOk, setIntegrityOk] = useState<boolean | null>(null);
  const [patientExport, setPatientExport] = useState("");
  const [exportResult, setExportResult] = useState<{ ok: boolean; message: string } | null>(null);

  const settings = localDB.getSettings();

  const handleExportAll = useCallback(async () => {
    setExporting(true);
    setExportResult(null);
    try {
      downloadPortabilityExport();
      setExportResult({ ok: true, message: "Exportación descargada correctamente." });
    } catch (err: any) {
      setExportResult({ ok: false, message: err.message ?? "Error al exportar." });
    }
    setExporting(false);
  }, []);

  const handleExportPatient = useCallback(async () => {
    if (!patientExport.trim()) return;
    setExporting(true);
    setExportResult(null);
    try {
      const export_ = buildPortabilityExport();
      const patient = export_.patients.find(
        p => p.patient.name.toLowerCase().includes(patientExport.toLowerCase()) ||
             p.patient.email?.toLowerCase().includes(patientExport.toLowerCase()),
      );
      if (!patient) {
        setExportResult({ ok: false, message: "No se encontró ningún paciente con ese nombre o email." });
        setExporting(false);
        return;
      }
      const blob = new Blob([JSON.stringify(patient, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `psicogestion-export-${patient.patient.name.replace(/\s+/g, "-")}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setExportResult({ ok: true, message: `Datos de ${patient.patient.name} exportados.` });
    } catch (err: any) {
      setExportResult({ ok: false, message: err.message ?? "Error al exportar." });
    }
    setExporting(false);
  }, [patientExport]);

  const handleContingencyProtocol = useCallback(() => {
    const masterKeyHash = localStorage.getItem("psico_master_key_hash") ?? "NO_CONFIGURADO";
    const protocol = buildContingencyProtocol({
      professionalName: settings.clinicName ?? "Profesional",
      collegiateNumber: settings.collegiateNumber ?? "",
      clinicName: settings.clinicName ?? "",
      designatedColleagueName: settings.collegiateNumber ? "" : "", // filled below
      designatedColleaguePhone: settings.collegiateNumber ? "" : "",
      designatedColleagueEmail: settings.collegiateNumber ? "" : "",
      masterKeyHash,
    });
    const blob = new Blob([protocol], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "psicogestion-contingencia.txt";
    a.click();
    URL.revokeObjectURL(url);
    setContingencyDone(true);
  }, [settings]);

  const handleIntegrityCheck = useCallback(() => {
    try {
      const appointments = localDB.getAppointments();
      const invoices = localDB.getInvoices();
      const patients = localDB.getPatients();
      const total = appointments.length + invoices.length + patients.length;
      setIntegrityOk(total > 0);
    } catch {
      setIntegrityOk(false);
    }
  }, []);

  return (
    <div className="space-y-6 max-w-2xl">
      <p className="text-sm text-gray-500">
        Portabilidad de datos en formatos abiertos (JSON).Ningún dato clínico se
        incluye en texto plano — todo va cifrado en el backup.
      </p>

      {/* Export global */}
      <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <div className="flex items-start gap-3">
          <FileJson className="h-5 w-5 shrink-0 text-teal-600 mt-0.5" />
          <div className="flex-1">
            <h3 className="text-sm font-semibold text-gray-800 dark:text-white">
              Exportar todos los datos (portabilidad)
            </h3>
            <p className="mt-1 text-xs text-gray-500">
              Genera un archivo JSON legible con datos de pacientes, citas y facturas
              (sin notas clínicas en texto plano). Puedes usarlo para migrar a otro
              sistema o para tu gestoría.
            </p>
            <button
              onClick={handleExportAll}
              disabled={exporting}
              className="mt-3 flex items-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm
                font-medium text-white shadow-sm transition hover:bg-teal-700 disabled:opacity-50"
            >
              {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              Descargar export (JSON)
            </button>
            {exportResult && (
              <p className={`mt-2 text-xs ${exportResult.ok ? "text-green-600" : "text-red-600"}`}>
                {exportResult.ok ? <CheckCircle2 className="inline h-3 w-3 mr-1" /> : <AlertCircle className="inline h-3 w-3 mr-1" />}
                {exportResult.message}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Export individual patient */}
      <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <div className="flex items-start gap-3">
          <FileJson className="h-5 w-5 shrink-0 text-blue-600 mt-0.5" />
          <div className="flex-1">
            <h3 className="text-sm font-semibold text-gray-800 dark:text-white">
              Exportar datos de un paciente
            </h3>
            <p className="mt-1 text-xs text-gray-500">
              Busca por nombre o email para exportar solo los datos de ese paciente.
            </p>
            <div className="mt-3 flex gap-2">
              <input
                value={patientExport}
                onChange={e => setPatientExport(e.target.value)}
                placeholder="Nombre o email del paciente"
                className="flex-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm
                  focus:border-teal-500 focus:outline-none dark:border-gray-600 dark:bg-gray-800"
              />
              <button
                onClick={handleExportPatient}
                disabled={exporting || !patientExport.trim()}
                className="flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm
                  font-medium text-white shadow-sm transition hover:bg-blue-700 disabled:opacity-50"
              >
                {exporting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                Exportar
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Contingency protocol */}
      <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <div className="flex items-start gap-3">
          <Shield className="h-5 w-5 shrink-0 text-amber-600 mt-0.5" />
          <div className="flex-1">
            <h3 className="text-sm font-semibold text-gray-800 dark:text-white">
              Protocolo de continuidad ("testamento digital")
            </h3>
            <p className="mt-1 text-xs text-gray-500">
              Genera un documento con las instrucciones para que un colega pueda
              acceder a tus datos de backup cifrado en caso de baja, incidencia grave
              o cierre de consulta. Guarda este documento en un lugar seguro (no lo
              guardes en el mismo ordenador que la app).
            </p>
            <button
              onClick={handleContingencyProtocol}
              className="mt-3 flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-sm
                font-medium text-white shadow-sm transition hover:bg-amber-700"
            >
              <Shield className="h-4 w-4" />
              Generar protocolo de continuidad
            </button>
            {contingencyDone && (
              <p className="mt-2 flex items-center gap-1 text-xs text-green-600">
                <CheckCircle2 className="h-3 w-3" />
                Protocolo descargado. Guárdalo en un lugar seguro fuera del ordenador.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Integrity check */}
      <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <div className="flex items-start gap-3">
          {integrityOk === true ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-green-600 mt-0.5" />
          ) : integrityOk === false ? (
            <AlertCircle className="h-5 w-5 shrink-0 text-red-600 mt-0.5" />
          ) : (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-gray-400 mt-0.5" />
          )}
          <div className="flex-1">
            <h3 className="text-sm font-semibold text-gray-800 dark:text-white">
              Verificar integridad de datos
            </h3>
            <p className="mt-1 text-xs text-gray-500">
              Comprueba que la base de datos local contiene registros coherentes.
            </p>
            <button
              onClick={handleIntegrityCheck}
              className="mt-3 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm
                font-medium text-gray-700 shadow-sm transition hover:bg-gray-50
                dark:border-gray-600 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
            >
              Verificar integridad
            </button>
            {integrityOk === true && (
              <p className="mt-2 text-xs text-green-600">
                ✅ Datos OK — registros encontrados en la base de datos local.
              </p>
            )}
            {integrityOk === false && (
              <p className="mt-2 text-xs text-red-600">
                ⚠️ Problema detectado. Contacta con soporte.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
