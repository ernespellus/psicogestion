import React from "react";
import { ShieldAlert, ShieldCheck, FileCode } from "lucide-react";

interface AiConsentModalProps {
  patientName?: string;
  onClose: () => void;
  onUseLocalTemplate: () => void;
  onGrantConsent: () => void;
}

// Diálogo de consentimiento explícito (RGPD) antes de procesar datos con IA.
export default function AiConsentModal({
  patientName,
  onClose,
  onUseLocalTemplate,
  onGrantConsent,
}: AiConsentModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 font-sans" onClick={onClose}>
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-lg p-5 space-y-4" onClick={e => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
          <div className="p-1.5 bg-amber-100 dark:bg-amber-950/40 rounded-md">
            <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          <h3 className="font-bold text-sm text-slate-900 dark:text-white">Consentimiento para procesamiento con IA</h3>
        </div>

        <div className="text-[12px] text-slate-600 dark:text-slate-300 leading-relaxed space-y-2">
          <p>
            Para redactar este informe con IA se enviarán a <strong>Google Gemini</strong> los
            datos clínicos del paciente <strong>{patientName}</strong> (ficha y notas
            de sesión descifradas). Se trata de datos de categoría especial (RGPD Art. 9), por lo
            que se requiere el <strong>consentimiento explícito</strong> del paciente.
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Si el paciente no consiente, puedes generar el mismo informe de forma <strong>100% local</strong>
            {" "}usando una plantilla (sin enviar datos a terceros).
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            onClick={onUseLocalTemplate}
            className="px-3 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer flex items-center justify-center gap-1.5"
          >
            <FileCode className="h-3.5 w-3.5" />
            Usar plantilla local
          </button>
          <button
            onClick={onGrantConsent}
            className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-md text-xs font-bold cursor-pointer flex items-center justify-center gap-1.5"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Otorgar consentimiento y continuar
          </button>
        </div>
      </div>
    </div>
  );
}
