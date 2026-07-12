/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from "react";
import { ShieldCheck, ShieldAlert, Key, Lock, Eye, EyeOff, Loader2, AlertCircle } from "lucide-react";
import { deriveKey, encryptText, decryptText, generateSalt } from "../utils/crypto";
import { localDB } from "../utils/localDB";

interface EncryptedDataGateProps {
  onUnlock: (cryptoKey: CryptoKey, masterKey: string) => void;
}

export default function EncryptedDataGate({ onUnlock }: EncryptedDataGateProps) {
  const [passphrase, setPassphrase] = useState("");
  const [showPassphrase, setShowPassphrase] = useState(false);
  const [isFirstTime, setIsFirstTime] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [securityConfig, setSecurityConfig] = useState(() => localDB.getSecurityConfig());

  useEffect(() => {
    // Check if we already have a verification dummy record, which means a key has been set before
    if (securityConfig.dummyEncryptedText && securityConfig.dummyIv) {
      setIsFirstTime(false);
    } else {
      setIsFirstTime(true);
    }
  }, [securityConfig]);

  const handleInitialize = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passphrase.length < 8) {
      setError("La clave maestra de cifrado debe tener al menos 8 caracteres por seguridad.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      // 1. Generate salt and derive CryptoKey
      const salt = generateSalt();
      const cryptoKey = await deriveKey(passphrase, salt);

      // 2. Encrypt a dummy text to allow verification later
      const { ciphertext, iv } = await encryptText("VERIFICADO_OK", cryptoKey);

      // 3. Save security config
      const newConfig = {
        salt,
        dummyEncryptedText: ciphertext,
        dummyIv: iv,
      };
      localDB.saveSecurityConfig(newConfig);
      setSecurityConfig(newConfig);

      // 4. Auto-encrypt any existing plain text session notes in local storage so they are protected
      const notes = localDB.getSessionNotes();
      for (const note of notes) {
        if (!note.encrypted) {
          const encrypted = await encryptText(note.content, cryptoKey);
          note.content = encrypted.ciphertext;
          note.iv = encrypted.iv;
          note.encrypted = true;
          localDB.saveSessionNote(note);
        }
      }

      setLoading(false);
      onUnlock(cryptoKey, passphrase);
    } catch (err: any) {
      console.error(err);
      setError("Ocurrió un error al configurar el cifrado: " + err.message);
      setLoading(false);
    }
  };

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passphrase) return;

    setLoading(true);
    setError(null);

    try {
      const salt = securityConfig.salt;
      const cryptoKey = await deriveKey(passphrase, salt);

      // Verify key by trying to decrypt dummy text
      if (securityConfig.dummyEncryptedText && securityConfig.dummyIv) {
        try {
          const decrypted = await decryptText(
            securityConfig.dummyEncryptedText,
            securityConfig.dummyIv,
            cryptoKey
          );

          if (decrypted === "VERIFICADO_OK") {
            setLoading(false);
            onUnlock(cryptoKey, passphrase);
          } else {
            throw new Error("Invalid password");
          }
        } catch {
          setError("Clave de cifrado incorrecta. No se pueden descifrar los historiales clínicos.");
          setLoading(false);
        }
      } else {
        setError("Error en la configuración del cifrado de la base de datos.");
        setLoading(false);
      }
    } catch (err: any) {
      console.error(err);
      setError("Error al validar clave: " + err.message);
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 font-sans transition-colors duration-300">
      <div className="sm:mx-auto sm:w-full sm:max-w-md">
        <div className="flex justify-center">
          <div className="p-3 bg-teal-100 dark:bg-teal-900 rounded-2xl">
            <Lock className="h-10 w-10 text-teal-600 dark:text-teal-300 animate-pulse" />
          </div>
        </div>
        <h2 className="mt-6 text-center text-3xl font-extrabold text-slate-900 dark:text-white tracking-tight">
          {isFirstTime ? "Configurar Cifrado Seguro" : "Desbloquear Consulta"}
        </h2>
        <p className="mt-2 text-center text-sm text-slate-600 dark:text-slate-400">
          {isFirstTime
            ? "Crea tu clave de cifrado de extremo a extremo para proteger historiales clínicos."
            : "Introduce tu clave para descifrar de forma segura los expedientes médicos."}
        </p>
      </div>

      <div className="mt-8 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white dark:bg-slate-800 py-8 px-4 shadow-xl rounded-2xl sm:px-10 border border-slate-100 dark:border-slate-700/50">
          {/* E2EE Info Callout */}
          <div className="mb-6 p-4 bg-teal-50 dark:bg-teal-950/40 rounded-xl border border-teal-100 dark:border-teal-900/50 flex gap-3 text-xs text-teal-800 dark:text-teal-200">
            <ShieldCheck className="h-5 w-5 shrink-0 text-teal-600 dark:text-teal-400" />
            <div>
              <span className="font-semibold block">Cifrado Militar AES-GCM 256-bit</span>
              Todos los historiales, fichas de pacientes y notas clínicas se cifran en tu navegador antes de guardarse. Tu contraseña nunca se envía a ningún servidor, garantizando privacidad absoluta (RGPD/HIPAA).
            </div>
          </div>

          <form onSubmit={isFirstTime ? handleInitialize : handleUnlock} className="space-y-6">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300">
                Clave Maestra de Cifrado
              </label>
              <div className="mt-1 relative rounded-md shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                  <Key className="h-5 w-5 text-slate-400 dark:text-slate-500" />
                </div>
                <input
                  type={showPassphrase ? "text" : "password"}
                  required
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  className="block w-full pl-10 pr-10 py-3 border border-slate-300 dark:border-slate-600 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 bg-slate-50 dark:bg-slate-700 text-slate-900 dark:text-white transition-all text-sm"
                  placeholder={isFirstTime ? "Crea una contraseña segura..." : "Tu contraseña maestra..."}
                  disabled={loading}
                />
                <button
                  type="button"
                  onClick={() => setShowPassphrase(!showPassphrase)}
                  className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 focus:outline-none"
                >
                  {showPassphrase ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                </button>
              </div>
              {isFirstTime && (
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Mínimo 8 caracteres. Escríbela en un lugar seguro; si la pierdes, **no será posible recuperar** tus registros clínicos.
                </p>
              )}
            </div>

            {error && (
              <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-100 dark:border-red-900/50 rounded-xl flex gap-2 text-xs text-red-800 dark:text-red-200">
                <AlertCircle className="h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
                <span className="font-medium">{error}</span>
              </div>
            )}

            <div>
              <button
                type="submit"
                disabled={loading}
                className="w-full flex justify-center py-3 px-4 border border-transparent rounded-xl shadow-md text-sm font-medium text-white bg-teal-600 hover:bg-teal-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-teal-500 disabled:opacity-50 transition-all cursor-pointer"
              >
                {loading ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : isFirstTime ? (
                  "Iniciar Consulta Cifrada"
                ) : (
                  "Desbloquear Historiales"
                )}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
