import React, { useState } from "react";
import { FileText } from "lucide-react";
import { addEncryptedAddendum } from "../../utils/clinicalNotes";
import { localDB } from "../../utils/localDB";
import { SessionNote } from "../../types";

interface AdendaModalProps {
  noteId: string;
  notes: SessionNote[];
  patientId: string;
  patientName: string;
  cryptoKey: CryptoKey;
  onClose: () => void;
  onSaved: () => void;
}

export default function AdendaModal({ noteId, notes, patientId, patientName, cryptoKey, onClose, onSaved }: AdendaModalProps) {
  const [addendumText, setAddendumText] = useState("");
  const [savingAddendum, setSavingAddendum] = useState(false);

  const note = notes.find(n => n.id === noteId);

  const handleSave = async () => {
    if (!note || !addendumText.trim()) return;
    setSavingAddendum(true);
    try {
      await addEncryptedAddendum(note, addendumText, cryptoKey);
      localDB.addAuditLog({
        patientId,
        patientName,
        action: "nota_modificada",
        details: `Adenda añadida a la nota "${note.title}" del ${new Date(note.date).toLocaleDateString("es-ES")}.`,
      });
      onSaved();
      onClose();
    } finally {
      setSavingAddendum(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-slate-900 rounded-lg w-full max-w-md p-5 shadow-2xl border border-slate-200 dark:border-slate-800 space-y-3">
        <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
          <FileText className="h-4 w-4 text-teal-600" />
          Añadir adenda a la nota
        </h3>
        <p className="text-[11px] text-slate-500 leading-snug">
          La nota original no se modifica (integridad de la historia clínica). La adenda se guarda cifrada y fechada aparte.
        </p>
        <textarea
          rows={4}
          value={addendumText}
          onChange={(e) => setAddendumText(e.target.value)}
          placeholder="Ej: Corrección del 5/7 — el dato de..."
          className="w-full px-2.5 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white focus:ring-1 focus:ring-teal-500"
        />
        <div className="flex justify-end gap-1.5">
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-950 cursor-pointer transition-all"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={!addendumText.trim() || savingAddendum}
            onClick={handleSave}
            className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-40 text-white rounded-md text-xs font-semibold cursor-pointer transition-colors"
          >
            {savingAddendum ? "Guardando…" : "Guardar adenda"}
          </button>
        </div>
      </div>
    </div>
  );
}
