/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { 
  Users, 
  Calendar, 
  DollarSign, 
  Activity, 
  Bell, 
  CheckCircle, 
  RefreshCw, 
  Send, 
  ShieldCheck, 
  ArrowUpRight,
  Database,
  Download,
  Upload,
  Check,
  X,
  AlertTriangle,
  Info,
  Clock,
  ShieldAlert,
  KeyRound
} from "lucide-react";
import { localDB } from "../utils/localDB";
import { Patient, Appointment, Invoice, SystemNotification, SessionNote } from "../types";
import { deriveKey, encryptText, decryptText, generateSalt } from "../utils/crypto";
import { isCountableForTotals } from "../utils/invoicing";
import MasterKeyRotationModal from "./MasterKeyRotationModal";
import IcalFeedSettings from "./IcalFeedSettings";
import BackupReminder, { markBackupDone } from "./BackupReminder";

interface DashboardViewProps {
  onNavigate: (tab: string, arg?: string) => void;
  masterKey: string;
  // Notifica a App una rotación de la clave maestra para actualizar la sesión.
  onKeyRotated?: (newKey: CryptoKey, newPhrase: string) => void;
}

export default function DashboardView({ onNavigate, masterKey, onKeyRotated }: DashboardViewProps) {
  const [keyRotationOpen, setKeyRotationOpen] = useState(false);
  const [patients, setPatients] = useState<Patient[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [notes, setNotes] = useState<SessionNote[]>([]);
  const [notifications, setNotifications] = useState<SystemNotification[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  // Backup & Restore state
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [backupStatus, setBackupStatus] = useState<{ type: "success" | "error" | null; message: string }>({ type: null, message: "" });

  // Retención de datos (configurable 5-25 años)
  const [retentionModalOpen, setRetentionModalOpen] = useState(false);
  const [retentionYears, setRetentionYears] = useState<number>(() => localDB.getSettings().retentionYears);
  const [retentionSaved, setRetentionSaved] = useState(false);
  // PSI-31 — Precio por defecto de sesión (facturación)
  const [defaultSessionPrice, setDefaultSessionPrice] = useState<number>(() => localDB.getSettings().defaultSessionPrice ?? 60);

  const handleSaveRetention = () => {
    const saved = localDB.saveSettings({ ...localDB.getSettings(), retentionYears, defaultSessionPrice });
    setRetentionYears(saved.retentionYears);
    setDefaultSessionPrice(saved.defaultSessionPrice ?? 60);
    setRetentionSaved(true);
    setTimeout(() => setRetentionSaved(false), 2500);
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateBackup = async () => {
    setIsProcessing(true);
    setBackupStatus({ type: null, message: "" });
    try {
      if (!masterKey) {
        throw new Error("No hay una clave maestra activa. Por favor, asegúrate de haber desbloqueado la consulta.");
      }

      // 1. Gather all local keys starting with "psico_"
      const backupData: Record<string, string> = {};
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && key.startsWith("psico_")) {
          const value = localStorage.getItem(key);
          if (value) {
            backupData[key] = value;
          }
        }
      }

      const plainText = JSON.stringify(backupData);

      // 2. Derive key using masterKey and a newly generated salt
      const salt = generateSalt();
      const key = await deriveKey(masterKey, salt);

      // 3. Encrypt data
      const { ciphertext, iv } = await encryptText(plainText, key);

      // 4. Create backup object
      const backupObj = {
        version: "1.0",
        timestamp: new Date().toISOString(),
        salt,
        iv,
        ciphertext
      };

      // 5. Trigger download
      const blob = new Blob([JSON.stringify(backupObj, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const dateStr = new Date().toISOString().split("T")[0];
      a.href = url;
      a.download = `backup_cifrado_consulta_${dateStr}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      // 6. Log in Audit logs if available
      try {
        localDB.addAuditLog({
          action: "EXPORT_BACKUP",
          details: `Exportada copia de seguridad cifrada de la base de datos local.`,
          patientId: undefined,
          patientName: "Sistema"
        });
      } catch (err) {
        console.warn("Could not log export backup audit log:", err);
      }

      setBackupStatus({
        type: "success",
        message: "¡Copia de seguridad generada y descargada con éxito de forma 100% segura!"
      });
      markBackupDone();
    } catch (err: any) {
      setBackupStatus({
        type: "error",
        message: `Error al generar la copia de seguridad: ${err.message || err}`
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRestoreBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIsProcessing(true);
    setBackupStatus({ type: null, message: "" });

    try {
      if (!masterKey) {
        throw new Error("No hay una clave maestra activa. Por favor, desbloquea la consulta primero.");
      }

      const fileText = await file.text();
      let backupObj: any;
      try {
        backupObj = JSON.parse(fileText);
      } catch {
        throw new Error("El archivo seleccionado no tiene un formato JSON válido.");
      }

      if (!backupObj.salt || !backupObj.iv || !backupObj.ciphertext) {
        throw new Error("El archivo no parece ser una copia de seguridad válida de esta aplicación (faltan metadatos de cifrado).");
      }

      // 1. Derive key with the backup salt and current masterKey
      const key = await deriveKey(masterKey, backupObj.salt);

      // 2. Decrypt ciphertext
      let decryptedText: string;
      try {
        decryptedText = await decryptText(backupObj.ciphertext, backupObj.iv, key);
      } catch (decErr) {
        throw new Error("No se pudo descifrar la copia de seguridad. Esto suele ocurrir si el archivo está dañado o si tu contraseña maestra actual es diferente a la contraseña con la que se creó el backup.");
      }

      // 3. Parse decrypted data
      let backupData: Record<string, string>;
      try {
        backupData = JSON.parse(decryptedText);
      } catch {
        throw new Error("El contenido descifrado no contiene una estructura de datos válida.");
      }

      // 4. Overwrite localStorage keys
      let keysRestoredCount = 0;
      Object.keys(backupData).forEach(k => {
        if (k.startsWith("psico_")) {
          localStorage.setItem(k, backupData[k]);
          keysRestoredCount++;
        }
      });

      if (keysRestoredCount === 0) {
        throw new Error("No se encontraron registros válidos de la consulta en esta copia de seguridad.");
      }

      // 5. Add audit log
      try {
        localDB.addAuditLog({
          action: "IMPORT_BACKUP",
          details: `Importada copia de seguridad cifrada con éxito (${keysRestoredCount} claves restauradas).`,
          patientId: undefined,
          patientName: "Sistema"
        });
      } catch (auditErr) {
        console.warn("Could not log import backup audit log:", auditErr);
      }

      setBackupStatus({
        type: "success",
        message: `¡Copia de seguridad restaurada correctamente! Se han recuperado ${keysRestoredCount} tablas/registros de la consulta. La página se recargará en unos instantes para aplicar los cambios.`
      });

      // Reload window after a short delay so the user can read the success message
      setTimeout(() => {
        window.location.reload();
      }, 3000);

    } catch (err: any) {
      setBackupStatus({
        type: "error",
        message: err.message || "Error desconocido al restaurar el backup."
      });
    } finally {
      setIsProcessing(false);
      // Reset input value
      e.target.value = "";
    }
  };

  const loadData = () => {
    setPatients(localDB.getPatients());
    setAppointments(localDB.getAppointments());
    setInvoices(localDB.getInvoices());
    setNotes(localDB.getSessionNotes());
    setNotifications(localDB.getNotifications());
  };

  const handleRefresh = () => {
    setRefreshing(true);
    setTimeout(() => {
      loadData();
      setRefreshing(false);
    }, 600);
  };

  // Calculations
  const activePatientsCount = patients.filter(p => p.status === "active").length;
  const pendingAppointments = appointments.filter(a => a.status === "scheduled");
  
  // Billing calculations (excluye borradores y facturas rectificadas — PSI-40)
  const countableInvoices = invoices.filter(isCountableForTotals);
  const totalInvoicedThisMonth = countableInvoices
    .filter(i => i.status === "paid")
    .reduce((sum, curr) => sum + curr.total, 0);

  const pendingCollection = countableInvoices
    .filter(i => i.status === "unpaid")
    .reduce((sum, curr) => sum + curr.total, 0);

  // Revisión de retención (no destructiva): pacientes dados de baja cuya antigüedad
  // supera el periodo configurado. Aproximación local basada en la fecha de alta
  // (el servidor usa updated_at en find_expired_records). La app nunca borra: solo
  // avisa para revisión/anonimización manual.
  const MS_PER_YEAR = 365.25 * 24 * 3600 * 1000;
  const expiredPatients = patients.filter(p => {
    if (p.status !== "inactive") return false;
    if ((p.name || "").toLowerCase().includes("anonimizado")) return false; // ya anonimizado
    const created = new Date(p.createdAt).getTime();
    if (Number.isNaN(created)) return false;
    return (Date.now() - created) / MS_PER_YEAR >= retentionYears;
  });

  // --- Estadísticas reales calculadas desde localDB --------------------------
  const now = new Date();
  const inThisMonth = (d: string) => {
    const dt = new Date(d);
    return !Number.isNaN(dt.getTime()) && dt.getMonth() === now.getMonth() && dt.getFullYear() === now.getFullYear();
  };

  // Altas de pacientes y sesiones registradas este mes
  const newPatientsThisMonth = patients.filter(p => inThisMonth(p.createdAt)).length;
  const sessionsThisMonth = notes.filter(n => inThisMonth(n.date)).length;

  // Evolución media (escala 1-10) sobre las notas con puntuación registrada
  const scoredNotes = notes.filter(n => typeof n.evolutionScore === "number" && n.evolutionScore > 0);
  const averageEvolution = scoredNotes.length
    ? Number((scoredNotes.reduce((s, n) => s + n.evolutionScore, 0) / scoredNotes.length).toFixed(1))
    : 0;
  // % de notas con evolución favorable (>= 6/10)
  const favorablePct = scoredNotes.length
    ? Math.round((scoredNotes.filter(n => n.evolutionScore >= 6).length / scoredNotes.length) * 100)
    : 0;

  // Ingresos cobrados este mes (por fecha de pago, o de emisión si no consta)
  const paidThisMonth = countableInvoices
    .filter(i => i.status === "paid" && inThisMonth(i.paymentDate || i.issueDate))
    .reduce((sum, curr) => sum + curr.total, 0);

  // Distribución por etiquetas clínicas (las tags NO se cifran)
  const TAG_PALETTE = ["bg-teal-500", "bg-blue-500", "bg-indigo-500", "bg-purple-500", "bg-amber-500"];
  const tagCounts: Record<string, number> = {};
  notes.forEach(n => (n.tags || []).forEach(t => { tagCounts[t] = (tagCounts[t] || 0) + 1; }));
  const totalTagOccurrences = Object.values(tagCounts).reduce((a, b) => a + b, 0);
  const categoryStats = Object.entries(tagCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, count], i) => ({
      name,
      count,
      percent: totalTagOccurrences ? Math.round((count / totalTagOccurrences) * 100) : 0,
      color: TAG_PALETTE[i % TAG_PALETTE.length],
    }));

  return (
    <div className="space-y-4 font-sans">
      {/* Backup Reminder (PSI-53) */}
      <BackupReminder onOpenBackup={() => setBackupModalOpen(true)} />

      {/* Upper Status Bar */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 pb-1.5 border-b border-slate-200 dark:border-slate-800/80">
        <div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white tracking-tight font-display">
            Panel de Control
          </h1>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Resumen estadístico de tu consulta psicológica autónoma.
          </p>
        </div>
        <div className="flex items-center gap-2 w-full sm:w-auto">
          {/* E2EE active badge */}
          <div className="flex items-center gap-1 px-2 py-1 bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-400 rounded-md border border-emerald-100/70 dark:border-emerald-900/40 text-[10px] font-semibold shadow-xs">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span>Cifrado E2EE Activo</span>
          </div>
          {/* Encrypted backup trigger button */}
          <button
            onClick={() => {
              setBackupStatus({ type: null, message: "" });
              setBackupModalOpen(true);
            }}
            className="flex items-center gap-1 px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/25 dark:hover:bg-indigo-900/35 text-indigo-700 dark:text-indigo-400 rounded-md border border-indigo-150 dark:border-indigo-900/40 text-[10px] font-bold shadow-xs cursor-pointer transition-all"
            title="Gestionar copias de seguridad"
          >
            <Database className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
            <span>Copia de Seguridad</span>
          </button>
          {/* Retención de datos */}
          <button
            onClick={() => setRetentionModalOpen(true)}
            className="flex items-center gap-1 px-2.5 py-1 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/25 dark:hover:bg-amber-900/35 text-amber-700 dark:text-amber-400 rounded-md border border-amber-200 dark:border-amber-900/40 text-[10px] font-bold shadow-xs cursor-pointer transition-all"
            title="Configurar periodo de retención legal de historiales"
          >
            <Clock className="h-3.5 w-3.5 shrink-0 text-amber-500" />
            <span>Retención: {retentionYears} años</span>
          </button>
          {/* Rotación de clave maestra */}
          <button
            onClick={() => setKeyRotationOpen(true)}
            className="flex items-center gap-1 px-2.5 py-1 bg-teal-50 hover:bg-teal-100 dark:bg-teal-950/25 dark:hover:bg-teal-900/35 text-teal-700 dark:text-teal-400 rounded-md border border-teal-200 dark:border-teal-900/40 text-[10px] font-bold shadow-xs cursor-pointer transition-all"
            title="Cambiar la clave maestra de cifrado (re-cifra las notas)"
          >
            <KeyRound className="h-3.5 w-3.5 shrink-0 text-teal-500" />
            <span>Clave maestra</span>
          </button>
          <button
            onClick={handleRefresh}
            className="p-1.5 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition-all cursor-pointer"
            title="Refrescar datos"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Numerical Bento Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* Patients Card */}
        <div 
          onClick={() => onNavigate("patients")}
          className="bg-white dark:bg-slate-900 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 cursor-pointer transition-all group relative overflow-hidden"
        >
          <div className="flex justify-between items-start">
            <div className="space-y-0.5">
              <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                Pacientes Activos
              </span>
              <p className="text-2xl font-bold font-mono text-slate-900 dark:text-white group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors">
                {activePatientsCount}
              </p>
            </div>
            <div className="p-1.5 bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400 rounded-md">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <span className="font-semibold text-teal-600">+{newPatientsThisMonth} este mes</span>
            <span>de {patients.length} expedientes</span>
          </p>
          <div className="absolute right-2 bottom-2 opacity-0 group-hover:opacity-100 transition-opacity">
            <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" />
          </div>
        </div>

        {/* Appointments Card */}
        <div 
          onClick={() => onNavigate("agenda")}
          className="bg-white dark:bg-slate-900 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 cursor-pointer transition-all group relative overflow-hidden"
        >
          <div className="flex justify-between items-start">
            <div className="space-y-0.5">
              <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                Citas Pendientes
              </span>
              <p className="text-2xl font-bold font-mono text-slate-900 dark:text-white group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors">
                {pendingAppointments.length}
              </p>
            </div>
            <div className="p-1.5 bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 rounded-md">
              <Calendar className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-[10px] text-slate-500 dark:text-slate-400 truncate">
            {pendingAppointments.length > 0 ? (
              <span className="font-semibold text-blue-600">Próxima: {pendingAppointments[0].date} - {pendingAppointments[0].time}</span>
            ) : (
              <span>Sin consultas programadas hoy</span>
            )}
          </p>
          <div className="absolute right-2 bottom-2 opacity-0 group-hover:opacity-100 transition-opacity">
            <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" />
          </div>
        </div>

        {/* Invoiced Card */}
        <div 
          onClick={() => onNavigate("billing")}
          className="bg-white dark:bg-slate-900 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 cursor-pointer transition-all group relative overflow-hidden"
        >
          <div className="flex justify-between items-start">
            <div className="space-y-0.5">
              <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                Ingresos Facturados
              </span>
              <p className="text-2xl font-bold font-mono text-slate-900 dark:text-white group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors">
                {totalInvoicedThisMonth.toFixed(2)}€
              </p>
            </div>
            <div className="p-1.5 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 rounded-md">
              <DollarSign className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
            <span className="font-semibold text-emerald-600">{paidThisMonth.toFixed(2)}€ este mes</span>
            <span>· exento de IVA</span>
          </p>
          <div className="absolute right-2 bottom-2 opacity-0 group-hover:opacity-100 transition-opacity">
            <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" />
          </div>
        </div>

        {/* Pending collection Card */}
        <div 
          onClick={() => onNavigate("billing")}
          className="bg-white dark:bg-slate-900 p-3.5 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 cursor-pointer transition-all group relative overflow-hidden"
        >
          <div className="flex justify-between items-start">
            <div className="space-y-0.5">
              <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                Pendiente de Cobro
              </span>
              <p className="text-2xl font-bold font-mono text-red-600 dark:text-red-400 transition-colors">
                {pendingCollection.toFixed(2)}€
              </p>
            </div>
            <div className="p-1.5 bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-400 rounded-md">
              <Activity className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-[10px] text-slate-500 dark:text-slate-400">
            {pendingCollection > 0 ? (
              <span className="font-semibold text-red-600">Requiere seguimiento</span>
            ) : (
              <span className="text-emerald-600 font-semibold">Al día con la facturación</span>
            )}
          </p>
          <div className="absolute right-2 bottom-2 opacity-0 group-hover:opacity-100 transition-opacity">
            <ArrowUpRight className="h-3.5 w-3.5 text-slate-400" />
          </div>
        </div>
      </div>

      {/* Visual Analytics Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Main Progression Analytics Chart */}
        <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs lg:col-span-2 space-y-3.5">
          <div className="flex justify-between items-center">
            <div>
              <h3 className="text-xs font-bold text-slate-800 dark:text-white font-display">
                Distribución de Patologías y Casos Clínicos
              </h3>
              <p className="text-[10px] text-slate-500">
                Basado en etiquetas asignadas a historiales de sesiones.
              </p>
            </div>
            <span className="text-[10px] px-2 py-0.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-sm font-medium">
              Evolución media: {averageEvolution}/10
            </span>
          </div>

          {/* Simple Visual horizontal bars represent patient categories */}
          <div className="space-y-3 pt-1">
            {categoryStats.length === 0 ? (
              <p className="text-[11px] text-slate-400 italic py-4 text-center">
                Aún no hay etiquetas clínicas en las notas de sesión para mostrar la distribución.
              </p>
            ) : categoryStats.map((item) => (
              <div key={item.name} className="space-y-1">
                <div className="flex justify-between text-[11px] font-medium text-slate-700 dark:text-slate-300">
                  <span>{item.name}</span>
                  <span className="text-slate-500 font-mono">{item.count} notas ({item.percent}%)</span>
                </div>
                <div className="w-full bg-slate-100 dark:bg-slate-800 rounded-sm h-1.5 overflow-hidden">
                  <div
                    className={`${item.color} h-1.5 rounded-sm`}
                    style={{ width: `${item.percent}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="mt-2.5 p-3 bg-teal-50/30 dark:bg-teal-950/10 rounded-md border border-teal-100/40 dark:border-teal-900/20 flex items-center gap-2.5">
            <div className="h-1.5 w-1.5 rounded-full bg-teal-500 animate-pulse shrink-0" />
            <p className="text-[10px] text-teal-800 dark:text-teal-300 font-medium leading-normal">
              {scoredNotes.length > 0 ? (
                <>
                  <span className="font-bold">{sessionsThisMonth}</span> sesiones registradas este mes ·
                  evolución media <span className="font-bold">{averageEvolution}/10</span> ·
                  el <span className="font-bold">{favorablePct}%</span> de las notas reflejan una evolución favorable (≥ 6/10).
                </>
              ) : (
                <>Registra notas de sesión con puntuación de evolución para ver aquí las métricas de progreso.</>
              )}
            </p>
          </div>
        </div>

        {/* Quick Agenda & Reminder Notifications */}
        <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs flex flex-col space-y-3">
          <div className="flex justify-between items-center">
            <div>
              <h3 className="text-xs font-bold text-slate-800 dark:text-white font-display">
                Notificaciones y Alertas
              </h3>
              <p className="text-[10px] text-slate-500">
                Mensajes automatizados de la consulta
              </p>
            </div>
            <Bell className="h-3.5 w-3.5 text-slate-400" />
          </div>

          {/* Notifications feed list */}
          <div className="space-y-2.5 overflow-y-auto max-h-[190px] pr-1 scrollbar-thin">
            {notifications.length === 0 ? (
              <p className="text-[11px] text-slate-400 italic text-center py-6">
                No hay alertas de notificaciones recientes.
              </p>
            ) : (
              notifications.map((notif) => (
                <div 
                  key={notif.id} 
                  className="p-2.5 bg-slate-50 dark:bg-slate-800/40 border border-slate-150 dark:border-slate-800 rounded-md text-[11px] space-y-1 hover:bg-slate-100/30 dark:hover:bg-slate-800/75 transition-colors"
                >
                  <div className="flex justify-between items-center">
                    <span className={`font-semibold px-1.5 py-0.5 rounded-sm text-[8px] uppercase tracking-wider ${
                      notif.recipientType === "patient" 
                        ? "bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300"
                        : "bg-teal-100 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300"
                    }`}>
                      {notif.recipientType === "patient" ? "Paciente" : "Consulta"}
                    </span>
                    <span className="text-[9px] text-slate-400 font-mono">
                      {new Date(notif.date).toLocaleDateString("es-ES")}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300 leading-normal">
                    {notif.message}
                  </p>
                  <div className="flex items-center justify-between pt-1 border-t border-slate-200/40 dark:border-slate-800/40 text-[9px] text-slate-400">
                    <span className="capitalize">Canal: {notif.channel}</span>
                    <span className="flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400 font-semibold font-mono">
                      <CheckCircle className="h-2.5 w-2.5" />
                      <span>Enviado</span>
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Revisión de retención de datos (RGPD / Ley 41/2002) — no destructiva */}
      <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-3">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400 rounded-md">
              <Clock className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-slate-800 dark:text-white font-display">
                Revisión de Retención de Historiales
              </h3>
              <p className="text-[10px] text-slate-500">
                Pacientes dados de baja con antigüedad &gt; {retentionYears} años. La app nunca borra: revisa y anonimiza manualmente.
              </p>
            </div>
          </div>
          <span className={`text-[10px] px-2 py-0.5 rounded-sm font-bold ${
            expiredPatients.length > 0
              ? "bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300"
              : "bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300"
          }`}>
            {expiredPatients.length} vencidos
          </span>
        </div>

        {expiredPatients.length === 0 ? (
          <div className="py-4 text-center text-[11px] text-slate-400 italic flex items-center justify-center gap-1.5">
            <CheckCircle className="h-3.5 w-3.5 text-emerald-500" />
            No hay historiales de baja que superen el periodo de retención configurado.
          </div>
        ) : (
          <div className="space-y-1.5 max-h-[220px] overflow-y-auto pr-1 scrollbar-thin">
            {expiredPatients.map(p => {
              const created = new Date(p.createdAt);
              const ageYears = Math.floor((Date.now() - created.getTime()) / MS_PER_YEAR);
              return (
                <div
                  key={p.id}
                  className="p-2.5 bg-amber-50/40 dark:bg-amber-950/10 border border-amber-150 dark:border-amber-900/30 rounded-md flex justify-between items-center text-[11px]"
                >
                  <div className="space-y-0.5 pr-2">
                    <span className="font-bold text-slate-900 dark:text-white block">{p.name}</span>
                    <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                      Baja lógica · alta hace ~{ageYears} años (desde {created.toLocaleDateString("es-ES")})
                    </span>
                  </div>
                  <button
                    onClick={() => onNavigate("patients", p.id)}
                    className="px-2 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded text-[9px] font-bold shrink-0 cursor-pointer flex items-center gap-1"
                    title="Abrir ficha para revisar o anonimizar"
                  >
                    <ShieldAlert className="h-3 w-3" />
                    Revisar / Anonimizar
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Quick Action Bento Shortcut */}
      <div className="p-4 bg-gradient-to-r from-teal-700 to-indigo-800 text-white rounded-lg shadow-xs border border-teal-600/30 flex flex-col md:flex-row justify-between items-center gap-4">
        <div className="space-y-0.5 text-center md:text-left">
          <h3 className="text-sm font-bold font-display">Generación de Informes por IA de Gemini</h3>
          <p className="text-[11px] text-teal-100/95 max-w-2xl font-sans leading-normal">
            Crea automáticamente informes de prórrogas de tratamiento, evaluaciones clínicas de inicio o resúmenes mensuales estructurados basados directamente en las notas de evolución del paciente.
          </p>
        </div>
        <button
          onClick={() => onNavigate("reports")}
          className="w-full md:w-auto px-4 py-2 bg-white text-teal-800 hover:bg-teal-50 active:scale-95 font-bold rounded-md shadow-xs text-xs transition-all cursor-pointer flex items-center justify-center gap-1.5 shrink-0"
        >
          <Send className="h-3.5 w-3.5 text-teal-700" />
          <span>Generar Informe Clínico</span>
        </button>
      </div>

      {/* Rotación de clave maestra */}
      <MasterKeyRotationModal
        open={keyRotationOpen}
        onClose={() => setKeyRotationOpen(false)}
        onRotated={(k, p) => { onKeyRotated?.(k, p); }}
      />

      {/* Feed iCal (PSI-52) */}
      <div className="rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-700 dark:bg-gray-900">
        <IcalFeedSettings />
      </div>

      {/* Retención de datos Modal */}
      {retentionModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 font-sans" onClick={() => setRetentionModalOpen(false)}>
          <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md p-5 space-y-4" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-amber-100 dark:bg-amber-950/40 rounded-md">
                  <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400" />
                </div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">Retención de Historiales</h3>
              </div>
              <button onClick={() => setRetentionModalOpen(false)} className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex gap-2 p-2.5 bg-amber-50 dark:bg-amber-950/20 rounded-md border border-amber-200/70 dark:border-amber-900/40 text-[11px] text-amber-800 dark:text-amber-200">
              <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
              <span>
                La Ley 41/2002 exige conservar las historias clínicas un <strong>mínimo de 5 años</strong>.
                Algunas comunidades exigen más (p. ej. <strong>Región de Murcia hasta 25 años</strong>).
                Ajusta el periodo según tu normativa autonómica. <strong>La app no borra datos nunca</strong>:
                superado el periodo, solo se te avisa de los pacientes dados de baja para que los revises
                y, si procede, los anonimices manualmente desde su ficha.
              </span>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Periodo de retención: <span className="font-mono text-amber-600 dark:text-amber-400 font-bold">{retentionYears} años</span>
              </label>
              <input
                type="range"
                min={5}
                max={25}
                step={1}
                value={retentionYears}
                onChange={(e) => setRetentionYears(Number(e.target.value))}
                className="w-full accent-amber-600 cursor-pointer"
              />
              <div className="flex justify-between text-[9px] text-slate-400 font-mono mt-0.5">
                <span>5 (mínimo legal)</span>
                <span>25 (máx. Murcia)</span>
              </div>
              <input
                type="number"
                min={5}
                max={25}
                value={retentionYears}
                onChange={(e) => setRetentionYears(Math.min(25, Math.max(5, Number(e.target.value) || 5)))}
                className="mt-2 w-24 px-2 py-1 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
              />
            </div>

            {/* PSI-31 — Precio por defecto de sesión */}
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                Precio por defecto de sesión (€): <span className="font-mono text-teal-600 dark:text-teal-400 font-bold">{defaultSessionPrice} €</span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  max={999}
                  step={5}
                  value={defaultSessionPrice}
                  onChange={(e) => setDefaultSessionPrice(Math.max(0, Number(e.target.value) || 0))}
                  className="w-24 px-2 py-1 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white font-mono"
                />
                <span className="text-[10px] text-slate-400">usado al crear facturas automáticamente y en el portal del paciente</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
              {retentionSaved && (
                <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1 mr-auto">
                  <Check className="h-3.5 w-3.5" /> Guardado
                </span>
              )}
              <button onClick={() => setRetentionModalOpen(false)} className="px-3 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                Cerrar
              </button>
              <button onClick={handleSaveRetention} className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-md text-xs font-semibold cursor-pointer">
                Guardar ajustes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Backup & Restore Modal */}
      {backupModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm overflow-y-auto animate-fadeIn">
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-2xl flex flex-col max-h-[95vh] overflow-hidden animate-scaleIn">
            
            {/* Modal Header */}
            <div className="flex justify-between items-center px-6 py-4 border-b border-slate-150 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-indigo-50 dark:bg-indigo-950/30 text-indigo-600 dark:text-indigo-400 rounded-lg">
                  <Database className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">
                    Copias de Seguridad Cifradas (E2EE)
                  </h3>
                  <p className="text-[10px] text-slate-500">
                    Respalda y restaura de forma segura toda la base de datos local de tu consulta.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBackupModalOpen(false)}
                className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-6 overflow-y-auto space-y-5">
              
              {/* E2EE Info Box */}
              <div className="p-3.5 bg-indigo-50/50 dark:bg-indigo-950/20 border border-indigo-100 dark:border-indigo-900/40 rounded-lg flex gap-3 text-xs leading-relaxed text-indigo-900 dark:text-indigo-300">
                <ShieldCheck className="h-5 w-5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold text-[11px]">Seguridad de Grado Militar (AES-GCM 256)</p>
                  <p className="text-slate-600 dark:text-slate-350 text-[11px] leading-normal">
                    La copia de seguridad se cifra directamente en tu navegador usando la clave derivada de tu <strong>Contraseña Maestra</strong>. Ni los servidores, ni terceros podrán acceder a tus registros clínicos si interceptan el archivo. Recuerda que para restaurar este archivo en el futuro necesitarás la contraseña maestra actual.
                  </p>
                </div>
              </div>

              {/* Status Banner */}
              {backupStatus.type && (
                <div className={`p-3.5 rounded-lg border flex gap-2.5 text-xs ${
                  backupStatus.type === "success" 
                    ? "bg-emerald-50 dark:bg-emerald-950/25 border-emerald-200 dark:border-emerald-900/45 text-emerald-900 dark:text-emerald-300"
                    : "bg-red-50 dark:bg-red-950/25 border-red-200 dark:border-red-900/45 text-red-900 dark:text-red-350"
                }`}>
                  {backupStatus.type === "success" ? (
                    <CheckCircle className="h-4.5 w-4.5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="h-4.5 w-4.5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-0.5">
                    <p className="font-bold text-[11px]">{backupStatus.type === "success" ? "Operación completada" : "Error en la operación"}</p>
                    <p className="text-[11px] leading-normal">{backupStatus.message}</p>
                  </div>
                </div>
              )}

              {/* Action Columns */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                
                {/* Export Column */}
                <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-950/20 flex flex-col justify-between space-y-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-slate-850 dark:text-slate-200 font-bold text-xs">
                      <Download className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                      <span>Exportar Base de Datos</span>
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-normal">
                      Descarga una copia de seguridad local que incluye pacientes, historias clínicas, notas, diagnósticos CIE-11, plantillas, facturación, genogramas y logs de auditoría.
                    </p>
                  </div>
                  
                  <button
                    type="button"
                    disabled={isProcessing}
                    onClick={handleCreateBackup}
                    className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-55 text-white text-xs font-bold rounded-md flex items-center justify-center gap-1.5 transition-all shadow-xs cursor-pointer"
                  >
                    {isProcessing ? (
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    <span>Descargar Backup Seguro</span>
                  </button>
                </div>

                {/* Import/Restore Column */}
                <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-950/20 flex flex-col justify-between space-y-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-slate-850 dark:text-slate-200 font-bold text-xs">
                      <Upload className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                      <span>Restaurar Base de Datos</span>
                    </div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 leading-normal">
                      Restaura la información de tu consulta a partir de un archivo de backup previamente descargado. Esto reemplazará los datos actuales del navegador de forma irreversible.
                    </p>
                  </div>

                  <div className="relative">
                    <input
                      type="file"
                      accept=".json"
                      disabled={isProcessing}
                      onChange={handleRestoreBackup}
                      id="restore-file-input"
                      className="hidden"
                    />
                    <label
                      htmlFor="restore-file-input"
                      className={`w-full py-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-750 dark:text-slate-250 text-xs font-bold rounded-md flex items-center justify-center gap-1.5 transition-all shadow-xs cursor-pointer border border-slate-200 dark:border-slate-700 ${
                        isProcessing ? "opacity-55 cursor-not-allowed" : ""
                      }`}
                    >
                      {isProcessing ? (
                        <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      <span>Seleccionar y Restaurar</span>
                    </label>
                  </div>
                </div>

              </div>

              {/* Security Advisory footer inside modal */}
              <div className="text-[9.5px] text-slate-400 dark:text-slate-500 leading-relaxed pt-1 flex gap-1.5 items-start">
                <Info className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <p>
                  <strong>Aviso de privacidad:</strong> Al restaurar un backup, se sobrescribirá cualquier dato actual registrado en este navegador de forma irreversible. Te recomendamos descargar una copia de seguridad actual antes de realizar cualquier restauración.
                </p>
              </div>

            </div>

            {/* Modal Footer */}
            <div className="flex justify-end px-6 py-4 bg-slate-50 dark:bg-slate-950/20 border-t border-slate-150 dark:border-slate-800">
              <button
                type="button"
                onClick={() => setBackupModalOpen(false)}
                className="px-4 py-1.5 border border-slate-250 dark:border-slate-800 rounded text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-850 transition-colors cursor-pointer"
              >
                Cerrar
              </button>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}
