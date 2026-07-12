/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from "react";
import { KeyRound, X, Loader2, AlertTriangle, ShieldCheck, Eye, EyeOff } from "lucide-react";
import { deriveKey, encryptText, decryptText, generateSalt } from "../utils/crypto";
import { localDB } from "../utils/localDB";

interface MasterKeyRotationModalProps {
  open: boolean;
  onClose: () => void;
  // Recibe la nueva clave derivada y la nueva frase para que App actualice su estado.
  onRotated: (newKey: CryptoKey, newPhrase: string) => void;
}

// Rotación de la clave maestra: verifica la clave actual, deriva una nueva y
// RE-CIFRA todas las notas locales con ella, sin pérdida de datos. Actualiza la
// configuración de seguridad (salt + verificador) y la sesión en memoria.
export default function MasterKeyRotationModal({ open, onClose, onRotated }: MasterKeyRotationModalProps) {
  const [currentPass, setCurrentPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [confirmPass, setConfirmPass] = useState("");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<string | null>(null);

  if (!open) return null;

  const reset = () => {
    setCurrentPass(""); setNewPass(""); setConfirmPass("");
    setError(null); setProgress(null); setLoading(false);
  };

  const close = () => { reset(); onClose(); };

  const handleRotate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPass.length < 8) { setError("La nueva clave debe tener al menos 8 caracteres."); return; }
    if (newPass !== confirmPass) { setError("La nueva clave y su confirmación no coinciden."); return; }
    if (newPass === currentPass) { setError("La nueva clave debe ser distinta de la actual."); return; }

    setLoading(true);
    try {
      const cfg = localDB.getSecurityConfig();
      if (!cfg.dummyEncryptedText || !cfg.dummyIv) {
        throw new Error("No hay cifrado configurado todavía.");
      }

      // 1. Verificar la clave actual descifrando el verificador.
      const oldKey = await deriveKey(currentPass, cfg.salt);
      let ok = false;
      try {
        ok = (await decryptText(cfg.dummyEncryptedText, cfg.dummyIv, oldKey)) === "VERIFICADO_OK";
      } catch { ok = false; }
      if (!ok) { setError("La clave maestra actual es incorrecta."); setLoading(false); return; }

      // 2. Derivar la nueva clave con un salt nuevo.
      const newSalt = generateSalt();
      const newKey = await deriveKey(newPass, newSalt);

      // 3. Re-cifrar todas las notas con la nueva clave.
      const notes = localDB.getSessionNotes();
      let done = 0;
      for (const note of notes) {
        let plain: string;
        if (note.encrypted && note.iv) {
          plain = await decryptText(note.content, note.iv, oldKey);
        } else {
          plain = note.content; // nota en claro: se cifra ahora
        }
        const { ciphertext, iv } = await encryptText(plain, newKey);
        note.content = ciphertext;
        note.iv = iv;
        note.encrypted = true;
        localDB.saveSessionNote(note);
        done++;
        setProgress(`Re-cifrando notas… ${done}/${notes.length}`);
      }

      // 4. Actualizar el verificador y el salt.
      const dummy = await encryptText("VERIFICADO_OK", newKey);
      localDB.saveSecurityConfig({ salt: newSalt, dummyEncryptedText: dummy.ciphertext, dummyIv: dummy.iv });

      // 5. Auditar (sin datos clínicos).
      localDB.addAuditLog({
        action: "clave_maestra_rotada",
        details: `Clave maestra rotada y ${notes.length} notas locales re-cifradas con la nueva clave.`,
        patientId: undefined,
        patientName: "Sistema",
      });

      onRotated(newKey, newPass);
      reset();
      onClose();
    } catch (err: any) {
      setError("Error durante la rotación: " + (err?.message || err));
      setLoading(false);
    }
  };

  const inputCls = "block w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-lg focus:outline-none focus:ring-2 focus:ring-teal-500 bg-slate-50 dark:bg-slate-700 text-slate-900 dark:text-white text-sm";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 font-sans" onClick={close}>
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-md p-5 space-y-4" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-teal-100 dark:bg-teal-950/40 rounded-md">
              <KeyRound className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            </div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">Cambiar clave maestra</h3>
          </div>
          <button onClick={close} className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-2 p-2.5 bg-amber-50 dark:bg-amber-950/20 rounded-md border border-amber-200/70 dark:border-amber-900/40 text-[11px] text-amber-800 dark:text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            Se re-cifrarán todas las notas locales con la nueva clave. <strong>No cierres la pestaña</strong>
            {" "}durante el proceso. Anota la nueva clave en un lugar seguro: si la pierdes, la caché local
            cifrada no podrá recuperarse.
          </span>
        </div>

        <form onSubmit={handleRotate} className="space-y-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Clave maestra actual</label>
            <input type={show ? "text" : "password"} required value={currentPass} onChange={e => setCurrentPass(e.target.value)} className={inputCls} disabled={loading} />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Nueva clave maestra</label>
            <input type={show ? "text" : "password"} required value={newPass} onChange={e => setNewPass(e.target.value)} className={inputCls} disabled={loading} />
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Confirmar nueva clave</label>
            <div className="relative">
              <input type={show ? "text" : "password"} required value={confirmPass} onChange={e => setConfirmPass(e.target.value)} className={inputCls} disabled={loading} />
              <button type="button" onClick={() => setShow(!show)} className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
                {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          {error && (
            <div className="p-2.5 bg-red-50 dark:bg-red-950/40 border border-red-100 dark:border-red-900/50 rounded-lg flex gap-2 text-[11px] text-red-800 dark:text-red-200">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span className="font-medium">{error}</span>
            </div>
          )}
          {loading && progress && (
            <p className="text-[11px] text-teal-600 dark:text-teal-400 font-medium flex items-center gap-1.5">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> {progress}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <button type="button" onClick={close} disabled={loading} className="px-3 py-1.5 border border-slate-200 dark:border-slate-800 rounded-md text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-50">
              Cancelar
            </button>
            <button type="submit" disabled={loading} className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-md text-xs font-semibold cursor-pointer disabled:opacity-50 flex items-center gap-1.5">
              {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
              Rotar clave
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
