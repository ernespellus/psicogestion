import React from "react";
import { Activity } from "lucide-react";

interface GenogramShortcutProps {
  patientName: string;
  onOpenGenogram: () => void;
}

export default function GenogramShortcut({ patientName, onOpenGenogram }: GenogramShortcutProps) {
  return (
    <div className="bg-white dark:bg-slate-900 p-4 rounded-lg border border-slate-200 dark:border-slate-800/80 shadow-xs space-y-2.5">
      <div className="flex justify-between items-center pb-1">
        <h4 className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Genograma Sistémico</h4>
        <span className="text-[9px] font-mono text-emerald-500 font-bold bg-emerald-50 dark:bg-emerald-950/20 px-1 py-0.2 rounded">Soporte Activo</span>
      </div>
      <p className="text-[11px] text-slate-500 leading-normal">
        Dibuja la estructura de la familia de {patientName.split(" ")[0]}, añade padres, parejas, hermanos, dececiones y analiza dinámicas relacionales (muy unidos, conflictivo, distante) según los lineamientos oficiales.
      </p>
      <button
        onClick={onOpenGenogram}
        className="w-full py-1.5 border border-teal-500 hover:bg-teal-50 dark:hover:bg-teal-950/40 text-teal-600 dark:text-teal-400 rounded text-xs font-semibold cursor-pointer transition-all flex items-center justify-center gap-1"
      >
        <Activity className="h-4 w-4" />
        <span>Configurar Genograma Familiar</span>
      </button>
    </div>
  );
}
