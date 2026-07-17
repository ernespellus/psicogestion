import React, { useState } from "react";
import { Link2, X, Check, Copy } from "lucide-react";

interface SendScaleLinkModalProps {
  instrument: string;
  link: string | null;
  loading: boolean;
  error: string | null;
  onClose: () => void;
}

// Modal v1 (PSI-26): muestra el enlace del portal para que el profesional lo
// copie y lo comparta manualmente (email/WhatsApp) con el paciente. El envío
// automático queda fuera de v1 (ver "Fuera de alcance" del ticket).
export default function SendScaleLinkModal({ instrument, link, loading, error, onClose }: SendScaleLinkModalProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Portapapeles no disponible: el enlace sigue visible para copiar a mano.
    }
  }

  return (
    <div className="fixed inset-0 z-55 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm overflow-y-auto animate-fadeIn">
      <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-md flex flex-col animate-scaleIn">
        <div className="flex justify-between items-center px-6 py-4 border-b border-slate-150 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Link2 className="h-5 w-5 text-teal-600" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white font-display">
              Enviar escala {instrument}
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          {loading && <p className="text-sm text-slate-500">Generando enlace...</p>}

          {error && (
            <p className="text-sm text-red-600 dark:text-red-400">{error}</p>
          )}

          {link && !loading && !error && (
            <>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Comparte este enlace con el paciente (email, WhatsApp...). Es de un solo uso
                y caduca a los 14 días; no requiere que el paciente inicie sesión.
              </p>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={link}
                  className="flex-1 text-xs font-mono px-2.5 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-200"
                  onFocus={(e) => e.currentTarget.select()}
                />
                <button
                  onClick={handleCopy}
                  className="px-3 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-xs font-semibold cursor-pointer transition-colors flex items-center gap-1"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {copied ? "Copiado" : "Copiar"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
