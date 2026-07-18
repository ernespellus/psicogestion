/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback } from "react";
import { Cloud, CloudOff, RefreshCw, CheckCircle2, UploadCloud, AlertTriangle } from "lucide-react";
import { pendingSyncCount, isSyncing, isSyncEnabled, syncNow, getSyncErrors } from "../lib/sync";
import { SyncError } from "../utils/localDB";

// Badge que refleja el estado del motor offline-first: cuántos cambios quedan
// por subir, si estamos sin conexión y si hay una sincronización en curso.
// Permite forzar una sincronización manual ("sincronizar ahora").
export default function SyncStatusBadge() {
  const [pending, setPending] = useState(() => pendingSyncCount());
  const [online, setOnline] = useState(() => navigator.onLine);
  const [syncing, setSyncing] = useState(() => isSyncing());
  const [errors, setErrors] = useState<SyncError[]>(() => getSyncErrors());

  const refresh = useCallback(() => {
    setPending(pendingSyncCount());
    setOnline(navigator.onLine);
    setSyncing(isSyncing());
    setErrors(getSyncErrors());
  }, []);

  useEffect(() => {
    // Refresco periódico (el outbox y el flag de sync cambian fuera de React).
    const id = setInterval(refresh, 2000);
    const onOnline = () => refresh();
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOnline);
    return () => {
      clearInterval(id);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOnline);
    };
  }, [refresh]);

  // Si Supabase no está configurado, la app es solo local: no mostramos estado de nube.
  if (!isSyncEnabled()) {
    return (
      <div className="flex items-center gap-1.5 px-1" title="Sin Supabase configurado: la app funciona solo en local">
        <CloudOff className="h-3 w-3 text-slate-500" />
        <span className="text-[9px] text-slate-500 font-semibold tracking-wider uppercase">Solo local</span>
      </div>
    );
  }

  const handleSyncNow = async () => {
    await syncNow();
    refresh();
  };

  let icon = <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />;
  let label = "Al día";
  let color = "text-emerald-400 border-emerald-900/50 bg-emerald-950/30";

  // Prioridad: error permanente > sin conexión > sincronizando > pendientes > al día.
  if (errors.length > 0 && online) {
    icon = <AlertTriangle className="h-3.5 w-3.5 text-red-500" />;
    label = `${errors.length} sin guardar`;
    color = "text-red-400 border-red-900/50 bg-red-950/30";
  } else if (!online) {
    icon = <CloudOff className="h-3.5 w-3.5 text-amber-500" />;
    label = pending > 0 ? `Sin conexión · ${pending}` : "Sin conexión";
    color = "text-amber-400 border-amber-900/50 bg-amber-950/30";
  } else if (syncing) {
    icon = <RefreshCw className="h-3.5 w-3.5 text-teal-400 animate-spin" />;
    label = "Sincronizando…";
    color = "text-teal-400 border-teal-900/50 bg-teal-950/30";
  } else if (pending > 0) {
    icon = <UploadCloud className="h-3.5 w-3.5 text-blue-400" />;
    label = `${pending} sin subir`;
    color = "text-blue-400 border-blue-900/50 bg-blue-950/30";
  }

  return (
    <button
      onClick={handleSyncNow}
      disabled={syncing || !online}
      title={
        errors.length > 0 && online
          ? errors.map(e => e.message).join(" · ")
          : online
            ? "Sincronizar ahora con Supabase"
            : "Sin conexión: los cambios se subirán al recuperar la conexión"
      }
      className={`w-full flex items-center justify-between gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-semibold transition-all cursor-pointer disabled:cursor-default ${color}`}
    >
      <span className="flex items-center gap-1.5">
        {online && !syncing ? <Cloud className="h-3.5 w-3.5 opacity-70" /> : null}
        {icon}
        <span>{label}</span>
      </span>
      {online && !syncing && pending > 0 && (
        <span className="text-[8px] uppercase tracking-wider opacity-80">Sincronizar</span>
      )}
    </button>
  );
}
