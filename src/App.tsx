/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, lazy, Suspense, useCallback } from "react";
import {
  Users,
  Calendar,
  DollarSign,
  FileText,
  LayoutDashboard,
  Lock,
  Menu,
  X,
  Activity,
  Bell,
  AlertCircle,
  Check,
  Search,
  Moon,
  Sun,
  Rows3,
  Receipt,
  Wallet,
  ChartBar,
  Settings,
} from "lucide-react";
import EncryptedDataGate from "./components/EncryptedDataGate";
import SyncStatusBadge from "./components/SyncStatusBadge";
import LoginView from "./components/LoginView";
import CommandPalette from "./components/CommandPalette";
import { supabase, supabaseEnabled } from "./lib/supabaseClient";
import { useAppSettings } from "./hooks/useAppSettings";
// Vistas pesadas cargadas bajo demanda (code-splitting) para reducir el bundle inicial.
const DashboardView = lazy(() => import("./components/DashboardView"));
const PatientManager = lazy(() => import("./components/PatientManager"));
const ProfessionalAgenda = lazy(() => import("./components/ProfessionalAgenda"));
const BillingManager = lazy(() => import("./components/BillingManager"));
const ExpensesManager = lazy(() => import("./components/ExpensesManager"));
const FinanceDashboard = lazy(() => import("./components/FinanceDashboard"));
const ReportGenerator = lazy(() => import("./components/ReportGenerator"));
const SettingsView = lazy(() => import("./components/SettingsView"));
import { localDB } from "./utils/localDB";
import { runDailyHousekeeping, toISODateLocal } from "./utils/billing";
import { isEvaluationOverdue, sortPendingEvaluations } from "./utils/evaluations";
import { startSync } from "./lib/sync";
import { SystemNotification } from "./types";

export default function App() {
  const [cryptoKey, setCryptoKey] = useState<CryptoKey | null>(null);
  const [masterKey, setMasterKey] = useState<string>("");
  const [activeTab, setActiveTab] = useState<string>("dashboard");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showCommandPalette, setShowCommandPalette] = useState(false);
  const { darkMode, compactMode, toggleDarkMode, toggleCompactMode } = useAppSettings();

  // Estado de la sesión de Supabase (nube). Solo aplica si Supabase está
  // configurado; en modo local la app no exige login.
  const [authChecked, setAuthChecked] = useState(!supabaseEnabled);
  const [signedIn, setSignedIn] = useState(false);

  useEffect(() => {
    if (!supabaseEnabled || !supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSignedIn(Boolean(data.session));
      setAuthChecked(true);
    });
    // Reacciona a login/logout/expiración de sesión.
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      setSignedIn(Boolean(session));
      // Si la sesión expira o se cierra, bloqueamos también la caché local.
      if (!session) {
        setCryptoKey(null);
        setMasterKey("");
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  // Arranca la sincronización offline-first con Supabase (no-op si no está
  // configurado o si no hay sesión: la app funciona igual en modo local) y
  // ejecuta el mantenimiento diario (marcado de facturas vencidas).
  useEffect(() => {
    if (cryptoKey) {
      startSync();
      runDailyHousekeeping();
    }
  }, [cryptoKey]);

  // Custom states for notifications and selected patient
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [showNotificationPanel, setShowNotificationPanel] = useState(false);
  const [dbTick, setDbTick] = useState(0);

  // Notification search and filter states
  const [notifSearch, setNotifSearch] = useState("");
  const [notifFilter, setNotifFilter] = useState<"all" | "note" | "evaluation" | "invoice" | "notification">("all");

  // Read data from database inside the component
  const allAppointments = cryptoKey ? localDB.getAppointments() : [];
  const pendingNotes = allAppointments.filter(
    (a) => a.status === "completed" && !a.clinicalNoteId
  );

  const allPatients = cryptoKey ? localDB.getPatients() : [];
  const today = toISODateLocal();
  const unsortedPendingEvaluations: { patientId: string; patientName: string; evalId: string; date: string; status: "pendiente"; tests: string; overdue: boolean }[] = [];
  allPatients.forEach((pat) => {
    if (pat.pastEvaluations) {
      pat.pastEvaluations.forEach((ev) => {
        if (ev.status === "pendiente") {
          unsortedPendingEvaluations.push({
            patientId: pat.id,
            patientName: pat.name,
            evalId: ev.id,
            date: ev.date,
            status: ev.status,
            tests: ev.tests,
            overdue: isEvaluationOverdue(ev, today),
          });
        }
      });
    }
  });
  // Vencidas primero (la más antigua encabeza), después por fecha (PSI-19).
  const pendingEvaluations = sortPendingEvaluations(unsortedPendingEvaluations, today);

  const allInvoices = cryptoKey ? localDB.getInvoices() : [];
  const unpaidInvoices = allInvoices.filter((i) => i.status === "unpaid");

  const allNotifications = cryptoKey ? localDB.getNotifications() : [];
  const pendingNotifications = allNotifications.filter(
    (n) => n.recipientType === "doctor" && n.status === "pending"
  );

  const totalNotificationCount = pendingNotes.length + pendingEvaluations.length + unpaidInvoices.length + pendingNotifications.length;

  // Filtered lists based on search query and category filter
  const filteredPendingNotes = pendingNotes.filter((app) => {
    if (notifFilter !== "all" && notifFilter !== "note") return false;
    if (!notifSearch) return true;
    const query = notifSearch.toLowerCase();
    return (
      app.patientName.toLowerCase().includes(query) ||
      (app.notes || "").toLowerCase().includes(query) ||
      app.date.toLowerCase().includes(query)
    );
  });

  const filteredPendingEvaluations = pendingEvaluations.filter((ev) => {
    if (notifFilter !== "all" && notifFilter !== "evaluation") return false;
    if (!notifSearch) return true;
    const query = notifSearch.toLowerCase();
    return (
      ev.patientName.toLowerCase().includes(query) ||
      ev.tests.toLowerCase().includes(query) ||
      ev.date.toLowerCase().includes(query)
    );
  });

  const filteredUnpaidInvoices = unpaidInvoices.filter((inv) => {
    if (notifFilter !== "all" && notifFilter !== "invoice") return false;
    if (!notifSearch) return true;
    const query = notifSearch.toLowerCase();
    return (
      inv.patientName.toLowerCase().includes(query) ||
      inv.invoiceNumber.toLowerCase().includes(query) ||
      inv.total.toString().includes(query) ||
      inv.dueDate.toLowerCase().includes(query)
    );
  });

  const filteredPendingNotifications = pendingNotifications.filter((notif) => {
    if (notifFilter !== "all" && notifFilter !== "notification") return false;
    if (!notifSearch) return true;
    const query = notifSearch.toLowerCase();
    return (
      notif.message.toLowerCase().includes(query) ||
      notif.date.toLowerCase().includes(query)
    );
  });

  const filteredTotalCount = filteredPendingNotes.length + filteredPendingEvaluations.length + filteredUnpaidInvoices.length + filteredPendingNotifications.length;

  const handleTaskAction = (taskType: "note" | "evaluation" | "invoice" | "notification", targetId: string, patientId?: string) => {
    if (taskType === "note" || taskType === "evaluation") {
      if (patientId) {
        setSelectedPatientId(patientId);
        setActiveTab("patients");
      }
    } else if (taskType === "invoice") {
      setActiveTab("billing");
    } else if (taskType === "notification") {
      const notif = allNotifications.find(n => n.id === targetId);
      if (notif) {
        notif.status = "sent";
        localDB.saveNotification(notif);
        setDbTick(t => t + 1);
      }
      if (notif?.message?.includes("pendiente") || notif?.type === "session_evolution") {
        const matchedPatient = allPatients.find(p => notif.message.includes(p.name) || (p.name.split(" ")[0] && notif.message.includes(p.name.split(" ")[0])));
        if (matchedPatient) {
          setSelectedPatientId(matchedPatient.id);
          setActiveTab("patients");
        } else {
          setActiveTab("patients");
        }
      }
    }
    setShowNotificationPanel(false);
    setMobileMenuOpen(false);
  };

  // Lock session - clear security keys instantly from memory
  const handleLockSession = () => {
    setCryptoKey(null);
    setMasterKey("");
    setActiveTab("dashboard");
  };

  const handleUnlock = (key: CryptoKey, phrase: string) => {
    setCryptoKey(key);
    setMasterKey(phrase);
  };

  // Cierra la sesión de Supabase (nube) además de bloquear la caché local.
  const handleSignOut = async () => {
    if (supabase) await supabase.auth.signOut();
    setSignedIn(false);
    handleLockSession();
  };

  // Nav helper for inner navigation links. Optionally abre un paciente concreto.
  const handleNavigate = (tab: string, patientId?: string) => {
    setActiveTab(tab);
    if (patientId) setSelectedPatientId(patientId);
    setMobileMenuOpen(false);
  };

  // ── Command palette navigation from cmd-nav event ───────────
  useEffect(() => {
    const handler = (e: Event) => {
      const tab = (e as CustomEvent<string>).detail;
      if (tab) setActiveTab(tab);
    };
    window.addEventListener("cmd-nav", handler);
    return () => window.removeEventListener("cmd-nav", handler);
  }, []);

  // ── Ctrl+K global shortcut ─────────────────────────────────
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        setShowCommandPalette(true);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  const handleCmdNavigateToPatient = useCallback((patientId: string) => {
    setSelectedPatientId(patientId);
    setActiveTab("patients");
  }, []);

  const handleCmdCreateAppointment = useCallback(() => {
    setActiveTab("agenda");
    setMobileMenuOpen(false);
  }, []);

  const handleCmdCreateNote = useCallback(() => {
    setActiveTab("agenda");
    setMobileMenuOpen(false);
  }, []);

  const handleCmdCreateInvoice = useCallback(() => {
    setActiveTab("billing");
    setMobileMenuOpen(false);
  }, []);

  // Esperando comprobación inicial de sesión (evita parpadeo del login).
  if (!authChecked) {
    return <div className="min-h-screen bg-slate-50 dark:bg-slate-950" />;
  }

  // 1er gate (solo con Supabase configurado): sesión de nube.
  if (supabaseEnabled && !signedIn) {
    return <LoginView onSignedIn={() => setSignedIn(true)} />;
  }

  // 2º gate: clave maestra de cifrado local.
  if (!cryptoKey) {
    return <EncryptedDataGate onUnlock={handleUnlock} />;
  }

  // Define sidebar navigation items
  const navItems = [
    { id: "dashboard", label: "Panel", icon: LayoutDashboard },
    { id: "patients", label: "Pacientes", icon: Users },
    { id: "agenda", label: "Agenda", icon: Calendar },
    { id: "billing", label: "Facturas", icon: DollarSign },
    { id: "expenses", label: "Gastos", icon: Receipt },
    { id: "finance", label: "Finanzas", icon: ChartBar },
    { id: "reports", label: "Informes IA", icon: FileText },
    { id: "settings", label: "Ajustes", icon: Settings },
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex font-sans transition-colors duration-300">
      {/* Skip to main content (accessibility) */}
      <a href="#main-content" className="skip-link">Saltar al contenido principal</a>
      
      {/* 1. Desktop Sidebar (Compact / High-Density) */}
      <aside className="hidden md:flex flex-col w-52 bg-slate-900 text-slate-300 border-r border-slate-800 shrink-0 select-none">
        <div className="p-3 border-b border-slate-800/80 flex items-center gap-2">
          <div className="p-1 bg-teal-600 text-white rounded-md">
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <h1 className="font-bold text-xs text-white tracking-tight leading-none">PsicoGestión</h1>
            <span className="text-[9px] text-teal-400 font-bold block mt-0.5 tracking-wider uppercase">Colegiado Clínico</span>
          </div>
        </div>

        {/* Navigation Items (Compact list) */}
        <nav className="flex-1 px-2 py-2.5 space-y-0.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-[11px] font-medium tracking-wide transition-all cursor-pointer ${
                  activeTab === item.id
                    ? "bg-teal-600 text-white shadow-sm font-semibold"
                    : "text-slate-400 hover:text-white hover:bg-slate-800/50"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Theme & Density Toggles */}
        <div className="px-2 flex items-center gap-1 border-b border-slate-800 pb-2 mb-1">
          <button
            onClick={toggleDarkMode}
            aria-label={darkMode ? "Desactivar modo oscuro" : "Activar modo oscuro"}
            title={darkMode ? "Modo claro" : "Modo oscuro"}
            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-[10px] font-semibold cursor-pointer transition-all border border-slate-700/50 text-slate-400 hover:text-white hover:bg-slate-800/50"
          >
            {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            <span>{darkMode ? "Claro" : "Oscuro"}</span>
          </button>
          <button
            onClick={toggleCompactMode}
            aria-label={compactMode ? "Modo normal" : "Modo compacto"}
            title={compactMode ? "Modo normal" : "Modo compacto"}
            className={`flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md text-[10px] font-semibold cursor-pointer transition-all border border-slate-700/50 ${compactMode ? "bg-teal-900/40 text-teal-300 border-teal-700/50" : "text-slate-400 hover:text-white hover:bg-slate-800/50"}`}
          >
            <Rows3 className="h-3.5 w-3.5" />
            <span>Compact</span>
          </button>
        </div>

        {/* Professional Details & Lock Button (Compact) */}
        <div className="p-2.5 border-t border-slate-800 space-y-2">
          {/* Campanita Task Button */}
          <button
            onClick={() => setShowNotificationPanel(!showNotificationPanel)}
            className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-md text-[11px] font-semibold cursor-pointer transition-all border ${
              totalNotificationCount > 0
                ? "bg-red-950/40 text-red-400 border-red-900/50 hover:bg-red-900/40"
                : "bg-emerald-950/40 text-emerald-400 border-emerald-900/50 hover:bg-emerald-900/40"
            }`}
          >
            <div className="flex items-center gap-1.5">
              <Bell className={`h-4 w-4 ${totalNotificationCount > 0 ? "animate-bounce text-red-500" : "text-emerald-500"}`} />
              <span>Tareas y Avisos</span>
            </div>
            <span className={`px-1.5 py-0.2 text-[9px] rounded-full font-bold ${
              totalNotificationCount > 0 ? "bg-red-500 text-white" : "bg-emerald-500 text-slate-950"
            }`}>
              {totalNotificationCount}
            </span>
          </button>

          {/* Estado de sincronización offline-first */}
          <SyncStatusBadge />

          <div className="flex items-center gap-1.5 px-1">
            <div className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-[9px] text-slate-500 font-semibold tracking-wider uppercase">Sesión Segura</span>
          </div>
          <button
            onClick={handleLockSession}
            className="w-full flex items-center justify-center gap-1.5 py-1.5 bg-slate-800 hover:bg-red-950 hover:text-red-300 text-slate-400 border border-slate-700/50 rounded-md text-[11px] font-medium cursor-pointer transition-all"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Cerrar Consulta</span>
          </button>
          {supabaseEnabled && (
            <button
              onClick={handleSignOut}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 text-slate-500 hover:text-slate-300 text-[10px] font-medium cursor-pointer transition-all"
              title="Cierra también la sesión de Supabase (nube)"
            >
              <X className="h-3 w-3" />
              <span>Cerrar sesión de nube</span>
            </button>
          )}
        </div>
      </aside>

      {/* 2. Mobile Header & Drawer */}
      <div className="flex-1 flex flex-col min-w-0">
        
        {/* Mobile top navigation bar */}
        <header className="md:hidden flex items-center justify-between p-3 bg-slate-900 text-white border-b border-slate-800 print:hidden shrink-0">
          <div className="flex items-center gap-2">
            <div className="p-1 bg-teal-600 text-white rounded">
              <Activity className="h-3.5 w-3.5" />
            </div>
            <span className="font-bold text-xs tracking-tight">PsicoGestión</span>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Mobile bell */}
            <button
              onClick={() => setShowNotificationPanel(!showNotificationPanel)}
              className={`p-1.5 rounded-full relative cursor-pointer ${
                totalNotificationCount > 0 ? "text-red-500 bg-red-950/20" : "text-emerald-500 bg-emerald-950/20"
              }`}
            >
              <Bell className="h-4 w-4" />
              {totalNotificationCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-red-600 text-[8px] font-bold text-white">
                  {totalNotificationCount}
                </span>
              )}
            </button>

            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="p-1 hover:bg-slate-800 rounded cursor-pointer"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </header>

        {/* Mobile Drawer Menu */}
        {mobileMenuOpen && (
          <div className="md:hidden fixed inset-0 top-[49px] bg-slate-950/95 z-40 p-3 space-y-3 flex flex-col font-sans border-t border-slate-900">
            <nav className="space-y-1 flex-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleNavigate(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold tracking-wide cursor-pointer ${
                      activeTab === item.id
                        ? "bg-teal-600 text-white shadow-sm"
                        : "text-slate-400 hover:text-white hover:bg-slate-900"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <button
              onClick={handleLockSession}
              className="w-full flex items-center justify-center gap-1.5 py-2 bg-slate-900 hover:bg-red-950 text-red-400 rounded-lg text-xs font-semibold cursor-pointer"
            >
              <Lock className="h-3.5 w-3.5" />
              <span>Cerrar Consulta Segura</span>
            </button>
          </div>
        )}

        {/* 3. Main Dashboard Viewport Content */}
        <main id="main-content" className="flex-1 p-3 md:p-4 overflow-y-auto max-w-full w-full mx-auto print:p-0" tabIndex={-1}>
          <Suspense fallback={
            <div className="flex items-center justify-center py-20 text-slate-400 text-xs gap-2">
              <Activity className="h-4 w-4 animate-pulse" />
              <span>Cargando módulo…</span>
            </div>
          }>
          {activeTab === "dashboard" && (
            <DashboardView
              onNavigate={handleNavigate}
              masterKey={masterKey}
              onKeyRotated={(k, p) => { setCryptoKey(k); setMasterKey(p); }}
            />
          )}
          {activeTab === "patients" && (
            <PatientManager 
              cryptoKey={cryptoKey} 
              masterKey={masterKey} 
              initialPatientId={selectedPatientId}
              onClearInitialPatientId={() => setSelectedPatientId(null)}
            />
          )}
          {activeTab === "agenda" && (
            <ProfessionalAgenda cryptoKey={cryptoKey} />
          )}
          {activeTab === "billing" && (
            <BillingManager />
          )}
          {activeTab === "expenses" && (
            <ExpensesManager />
          )}
          {activeTab === "finance" && (
            <FinanceDashboard />
          )}
          {activeTab === "reports" && (
            <ReportGenerator cryptoKey={cryptoKey} masterKey={masterKey} />
          )}
          {activeTab === "settings" && <SettingsView />}
          </Suspense>
        </main>
      </div>

      {/* --- Command Palette (Ctrl+K) --- */}
      <CommandPalette
        isOpen={showCommandPalette}
        onClose={() => setShowCommandPalette(false)}
        onNavigateToPatient={handleCmdNavigateToPatient}
        onCreateAppointment={handleCmdCreateAppointment}
        onCreateNote={handleCmdCreateNote}
        onCreateInvoice={handleCmdCreateInvoice}
        activeTab={activeTab}
      />

      {/* --- Floating Notifications & Pending Tasks Panel --- */}
      {showNotificationPanel && (
        <div className="fixed inset-0 z-50 overflow-hidden font-sans pointer-events-none">
          {/* Backdrop for closing panel when clicking outside */}
          <div 
            className="absolute inset-0 bg-black/10 pointer-events-auto"
            onClick={() => setShowNotificationPanel(false)}
          />
          
          <div className="absolute bottom-16 md:bottom-28 left-4 md:left-[214px] w-[calc(100vw-32px)] md:w-96 max-w-md bg-white dark:bg-slate-900 rounded-lg shadow-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 pointer-events-auto max-h-[75vh] flex flex-col transition-all duration-300">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
              <div className="flex items-center gap-1.5">
                <Bell className={`h-4.5 w-4.5 ${totalNotificationCount > 0 ? "text-red-500 animate-bounce" : "text-emerald-500"}`} />
                <h3 className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider font-display">
                  Tareas y Avisos Pendientes
                </h3>
              </div>
              <button
                onClick={() => setShowNotificationPanel(false)}
                className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded text-slate-400 cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Search and Filters Bar */}
            {totalNotificationCount > 0 && (
              <div className="space-y-2">
                {/* Search Input */}
                <div className="relative">
                  <span className="absolute inset-y-0 left-0 flex items-center pl-2.5 pointer-events-none">
                    <Search className="h-3.5 w-3.5 text-slate-400" />
                  </span>
                  <input
                    type="text"
                    value={notifSearch}
                    onChange={(e) => setNotifSearch(e.target.value)}
                    placeholder="Buscar por paciente, motivo, factura..."
                    className="w-full pl-8 pr-7 py-1.5 text-[11px] rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-hidden focus:ring-1 focus:ring-teal-500"
                  />
                  {notifSearch && (
                    <button
                      onClick={() => setNotifSearch("")}
                      className="absolute inset-y-0 right-0 flex items-center pr-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-white cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>

                {/* Filter Pills */}
                <div className="flex gap-1 overflow-x-auto pb-1 scrollbar-none text-[9px] font-bold">
                  <button
                    onClick={() => setNotifFilter("all")}
                    className={`px-2 py-1 rounded-full border transition-all shrink-0 cursor-pointer flex items-center gap-1 ${
                      notifFilter === "all"
                        ? "bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100"
                        : "bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-850"
                    }`}
                  >
                    <span>Todas</span>
                    <span className={`px-1 rounded-full text-[8px] ${
                      notifFilter === "all" ? "bg-teal-500 text-slate-950" : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                    }`}>
                      {totalNotificationCount}
                    </span>
                  </button>

                  <button
                    onClick={() => setNotifFilter("note")}
                    className={`px-2 py-1 rounded-full border transition-all shrink-0 cursor-pointer flex items-center gap-1 ${
                      notifFilter === "note"
                        ? "bg-red-600 text-white border-red-600"
                        : "bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-850"
                    }`}
                  >
                    <span>Notas</span>
                    <span className={`px-1 rounded-full text-[8px] ${
                      notifFilter === "note" ? "bg-white text-red-600" : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                    }`}>
                      {pendingNotes.length}
                    </span>
                  </button>

                  <button
                    onClick={() => setNotifFilter("evaluation")}
                    className={`px-2 py-1 rounded-full border transition-all shrink-0 cursor-pointer flex items-center gap-1 ${
                      notifFilter === "evaluation"
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-850"
                    }`}
                  >
                    <span>Evaluaciones</span>
                    <span className={`px-1 rounded-full text-[8px] ${
                      notifFilter === "evaluation" ? "bg-white text-blue-600" : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                    }`}>
                      {pendingEvaluations.length}
                    </span>
                  </button>

                  <button
                    onClick={() => setNotifFilter("invoice")}
                    className={`px-2 py-1 rounded-full border transition-all shrink-0 cursor-pointer flex items-center gap-1 ${
                      notifFilter === "invoice"
                        ? "bg-amber-600 text-white border-amber-600"
                        : "bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-850"
                    }`}
                  >
                    <span>Facturas</span>
                    <span className={`px-1 rounded-full text-[8px] ${
                      notifFilter === "invoice" ? "bg-white text-amber-600" : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                    }`}>
                      {unpaidInvoices.length}
                    </span>
                  </button>

                  <button
                    onClick={() => setNotifFilter("notification")}
                    className={`px-2 py-1 rounded-full border transition-all shrink-0 cursor-pointer flex items-center gap-1 ${
                      notifFilter === "notification"
                        ? "bg-teal-600 text-white border-teal-600"
                        : "bg-slate-50 dark:bg-slate-950 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-850"
                    }`}
                  >
                    <span>Alertas</span>
                    <span className={`px-1 rounded-full text-[8px] ${
                      notifFilter === "notification" ? "bg-white text-teal-600" : "bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300"
                    }`}>
                      {pendingNotifications.length}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* List of Actionable Tasks */}
            <div className="flex-1 overflow-y-auto space-y-2.5 max-h-[50vh] pr-1 scrollbar-thin">
              {totalNotificationCount === 0 ? (
                <div className="py-8 text-center text-slate-400 italic space-y-2">
                  <Check className="h-8 w-8 text-emerald-500 mx-auto" />
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-400">¡Al día! No tienes tareas ni notas obligatorias pendientes.</p>
                </div>
              ) : filteredTotalCount === 0 ? (
                <div className="py-8 text-center text-slate-400 italic space-y-2 pointer-events-auto">
                  <AlertCircle className="h-8 w-8 text-slate-300 dark:text-slate-700 mx-auto" />
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    No se encontraron tareas con los filtros actuales.
                  </p>
                  {(notifSearch || notifFilter !== "all") && (
                    <button
                      onClick={() => {
                        setNotifSearch("");
                        setNotifFilter("all");
                      }}
                      className="px-2.5 py-1 text-[10px] font-bold text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/40 rounded border border-teal-100 dark:border-teal-900/40 cursor-pointer hover:bg-teal-100/80 transition-all"
                    >
                      Limpiar Filtros
                    </button>
                  )}
                </div>
              ) : (
                <>
                  {/* Category 1: Pending Clinical Notes (Urgent Action Required) */}
                  {filteredPendingNotes.length > 0 && (
                    <div className="space-y-1">
                      <h4 className="text-[9px] font-bold text-red-500 uppercase tracking-wider flex items-center gap-1">
                        <AlertCircle className="h-3 w-3 shrink-0" />
                        Notas Clínicas Obligatorias Pendientes ({filteredPendingNotes.length})
                      </h4>
                      <div className="space-y-1">
                        {filteredPendingNotes.map((app) => (
                          <div 
                            key={app.id}
                            onClick={() => handleTaskAction("note", app.id, app.patientId)}
                            className="p-2 bg-red-50/50 dark:bg-red-950/10 hover:bg-red-50 dark:hover:bg-red-950/20 border border-red-100 dark:border-red-900/40 rounded-md cursor-pointer transition-all flex justify-between items-center text-[11px]"
                          >
                            <div className="space-y-0.5 pr-1.5">
                              <span className="font-bold text-slate-900 dark:text-white block">
                                {app.patientName}
                              </span>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                                Sesión realizada el {new Date(app.date).toLocaleDateString("es-ES")} ({app.time})
                              </span>
                            </div>
                            <span className="text-[9px] font-bold px-1.5 py-0.5 bg-red-600 text-white rounded shrink-0">Redactar</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Category 2: Pending Evaluations */}
                  {filteredPendingEvaluations.length > 0 && (
                    <div className="space-y-1 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                      <h4 className="text-[9px] font-bold text-blue-500 uppercase tracking-wider">
                        Evaluaciones Diagnósticas Pendientes ({filteredPendingEvaluations.length})
                      </h4>
                      <div className="space-y-1">
                        {filteredPendingEvaluations.map((ev) => (
                          <div 
                            key={ev.evalId}
                            onClick={() => handleTaskAction("evaluation", ev.evalId, ev.patientId)}
                            className="p-2 bg-blue-50/40 dark:bg-blue-950/10 hover:bg-blue-50 dark:hover:bg-blue-950/25 border border-blue-100/60 dark:border-blue-900/30 rounded-md cursor-pointer transition-all flex justify-between items-center text-[11px]"
                          >
                            <div className="space-y-0.5 pr-1.5">
                              <span className="font-bold text-slate-900 dark:text-white block">
                                {ev.patientName}
                                {ev.overdue && (
                                  <span className="ml-1.5 text-[9px] font-bold px-1.5 py-0.5 bg-red-600 text-white rounded align-middle">Vencida</span>
                                )}
                              </span>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 block">
                                Cuestionario: {ev.tests} (Programado: {ev.date})
                              </span>
                            </div>
                            <span className="text-[9px] font-bold px-1.5 py-0.5 bg-blue-600 text-white rounded shrink-0">Pasar</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Category 3: Unpaid Invoices */}
                  {filteredUnpaidInvoices.length > 0 && (
                    <div className="space-y-1 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                      <h4 className="text-[9px] font-bold text-amber-500 uppercase tracking-wider">
                        Facturas Pendientes de Cobro ({filteredUnpaidInvoices.length})
                      </h4>
                      <div className="space-y-1">
                        {filteredUnpaidInvoices.map((inv) => (
                          <div 
                            key={inv.id}
                            onClick={() => handleTaskAction("invoice", inv.id)}
                            className="p-2 bg-amber-50/40 dark:bg-amber-950/10 hover:bg-amber-50 dark:hover:bg-amber-950/25 border border-amber-150 dark:border-amber-900/30 rounded-md cursor-pointer transition-all flex justify-between items-center text-[11px]"
                          >
                            <div className="space-y-0.5 pr-1.5 font-sans">
                              <span className="font-bold text-slate-900 dark:text-white block">
                                {inv.patientName} - Factura {inv.invoiceNumber}
                              </span>
                              <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-mono">
                                Total: {inv.total.toFixed(2)}€ | Vence el {new Date(inv.dueDate).toLocaleDateString("es-ES")}
                              </span>
                            </div>
                            <span className="text-[9px] font-bold px-1.5 py-0.5 bg-amber-600 text-white rounded shrink-0">Ver Cobro</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Category 4: General System Notifications */}
                  {filteredPendingNotifications.length > 0 && (
                    <div className="space-y-1 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                      <h4 className="text-[9px] font-bold text-teal-500 uppercase tracking-wider">
                        Mensajes del Sistema y Alertas ({filteredPendingNotifications.length})
                      </h4>
                      <div className="space-y-1">
                        {filteredPendingNotifications.map((notif) => (
                          <div 
                            key={notif.id}
                            onClick={() => handleTaskAction("notification", notif.id)}
                            className="p-2 bg-teal-50/30 dark:bg-teal-950/10 hover:bg-teal-50 dark:hover:bg-teal-950/25 border border-teal-100/50 dark:border-teal-900/30 rounded-md cursor-pointer transition-all flex justify-between items-start gap-1.5 text-[11px]"
                          >
                            <div className="space-y-0.5 flex-1 pr-1.5">
                              <p className="text-slate-700 dark:text-slate-300 font-medium leading-tight text-[10.5px]">
                                {notif.message}
                              </p>
                              <span className="text-[9px] text-slate-400 block font-mono">
                                {new Date(notif.date).toLocaleDateString("es-ES")}
                              </span>
                            </div>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleTaskAction("notification", notif.id);
                              }}
                              className="px-1.5 py-0.5 bg-teal-600 text-white rounded text-[8px] font-bold hover:bg-teal-700 shrink-0"
                              title="Marcar como leída"
                            >
                              Leída
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-850 text-center">
              <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider font-mono">
                PsicoGestión Compliance Engine
              </span>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
